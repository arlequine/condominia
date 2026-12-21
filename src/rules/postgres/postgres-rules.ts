// Postgres adapter for the rules port (spec HU-12 §5). Schema: supabase/migrations/*_rules.sql.
import { selectSubdivision } from "../../catalog/postgres/postgres-catalog.ts";
import { err, ok } from "../../catalog/types.ts";
import type { Result, SubdivisionId, SubdivisionLocation } from "../../catalog/types.ts";
import { isUuid, violatesUnique } from "../../postgres/database.ts";
import type { Queryable, Transact } from "../../postgres/database.ts";
import type { RuleArticleRepository, RulebookRepository, RuleSearch } from "../ports.ts";
import type { RuleArticle, RuleArticleId, RuleAuditEntry, Rulebook, RulebookId, RuleChunk, RuleMatch } from "../types.ts";

const TITLE_KEY = "rule_articles_title_key";
const RULEBOOK = `id, subdivision_id as "subdivisionId", name, normalized_name as "normalizedName"`;
const ARTICLE = `id, rulebook_id as "rulebookId", subdivision_id as "subdivisionId", title, normalized_title as "normalizedTitle", body, version, status`;

export class PostgresRules implements RulebookRepository, RuleArticleRepository, RuleSearch {
  private readonly transact: Transact;
  constructor(transact: Transact) {
    this.transact = transact;
  }

  async findSubdivision(id: SubdivisionId): Promise<SubdivisionLocation | null> {
    return this.transact((db) => selectSubdivision(db, id));
  }

  async findRulebook(id: RulebookId): Promise<Rulebook | null> {
    if (!isUuid(id)) return null;
    return this.transact(async (db) => {
      const { rows } = await db.query<Rulebook>(`select ${RULEBOOK} from public.rulebooks where id = $1`, [id]);
      return rows[0] ?? null;
    });
  }

  async findRulebookByName(subdivisionId: SubdivisionId, normalizedName: string): Promise<Rulebook | null> {
    return this.transact(async (db) => {
      const { rows } = await db.query<Rulebook>(`select ${RULEBOOK} from public.rulebooks where subdivision_id = $1 and normalized_name = $2`, [
        subdivisionId,
        normalizedName,
      ]);
      return rows[0] ?? null;
    });
  }

  async saveRulebook(rulebook: Rulebook, audit: RuleAuditEntry): Promise<Result<void, { conflict: true }>> {
    return this.saveUnlessRepeated("rulebooks_subdivision_id_normalized_name_key", audit, (db) =>
      db.query("insert into public.rulebooks (id, subdivision_id, name, normalized_name) values ($1, $2, $3, $4)", [
        rulebook.id,
        rulebook.subdivisionId,
        rulebook.name,
        rulebook.normalizedName,
      ]),
    );
  }

  async findArticle(id: RuleArticleId): Promise<RuleArticle | null> {
    if (!isUuid(id)) return null;
    return this.transact(async (db) => {
      const { rows } = await db.query<RuleArticle>(`select ${ARTICLE} from public.rule_articles where id = $1 and status <> 'withdrawn'`, [id]);
      return rows[0] ?? null;
    });
  }

  async findByNormalizedTitle(rulebookId: RulebookId, normalizedTitle: string): Promise<RuleArticle | null> {
    return this.transact(async (db) => {
      const { rows } = await db.query<RuleArticle>(
        `select ${ARTICLE} from public.rule_articles where rulebook_id = $1 and normalized_title = $2 and status <> 'withdrawn'`,
        [rulebookId, normalizedTitle],
      );
      return rows[0] ?? null;
    });
  }

  async save(article: RuleArticle, audit: RuleAuditEntry): Promise<Result<void, { conflict: true }>> {
    // No version or status: every article starts pending at version 1, and the app role cannot choose others.
    return this.saveUnlessRepeated(TITLE_KEY, audit, (db) =>
      db.query("insert into public.rule_articles (id, rulebook_id, subdivision_id, title, normalized_title, body) values ($1, $2, $3, $4, $5, $6)", [
        article.id,
        article.rulebookId,
        article.subdivisionId,
        article.title,
        article.normalizedTitle,
        article.body,
      ]),
    );
  }

  async saveEdit(article: RuleArticle, audit: RuleAuditEntry): Promise<Result<void, { conflict: "version" | "title" }>> {
    try {
      return await this.change(
        article.id,
        article.version - 1,
        audit,
        "title = $3, normalized_title = $4, body = $5, version = version + 1, status = 'pending'",
        [article.title, article.normalizedTitle, article.body],
      );
    } catch (error) {
      if (violatesUnique(error, TITLE_KEY)) return err({ conflict: "title" });
      throw error;
    }
  }

  async saveWithdrawal(id: RuleArticleId, version: number, audit: RuleAuditEntry): Promise<Result<void, { conflict: "version" }>> {
    return this.change(id, version, audit, "status = 'withdrawn'", []);
  }

  /** The change, the chunks that no longer say what the article says, and the audit entry: all or nothing (R-03, R-16). */
  private change(id: RuleArticleId, version: number, audit: RuleAuditEntry, set: string, values: string[]): Promise<Result<void, { conflict: "version" }>> {
    return this.transact(async (db) => {
      // First of all, because it locks the row: if it is being indexed, either its chunks are already there to be
      // deleted below, or they will find another version and be discarded (R-05).
      const { rowCount } = await db.query(`update public.rule_articles set ${set} where id = $1 and version = $2 and status <> 'withdrawn'`, [
        id,
        version,
        ...values,
      ]);
      if (rowCount === 0) return err({ conflict: "version" });
      await db.query("delete from public.rule_chunks where article_id = $1", [id]);
      await insertAudit(db, audit);
      return ok(undefined);
    });
  }

  /** What is saved and its audit entry: both or neither (R-03). */
  private async saveUnlessRepeated(
    constraint: string,
    audit: RuleAuditEntry,
    insert: (db: Queryable) => Promise<unknown>,
  ): Promise<Result<void, { conflict: true }>> {
    try {
      await this.transact(async (db) => {
        await insert(db);
        await insertAudit(db, audit);
      });
      return ok(undefined);
    } catch (error) {
      if (violatesUnique(error, constraint)) return err({ conflict: true });
      throw error;
    }
  }

  async findClosest(embedding: number[], options: { minSimilarity: number; limit: number }): Promise<RuleMatch[]> {
    return this.transact(async (db) => {
      // It does not filter by user: RLS does, in this same query, so what they cannot see takes no place (R-07).
      // <=> is the cosine distance: 1 - similarity.
      const { rows } = await db.query<RuleMatch>(
        `select * from (
           select c.article_id as "articleId", a.title, b.name as rulebook, d.name as subdivision, c.content as text,
                  1 - (c.embedding operator(extensions.<=>) $1::extensions.vector) as similarity
           from public.rule_chunks c
           join public.rule_articles a on a.id = c.article_id
           join public.rulebooks b on b.id = a.rulebook_id
           join public.subdivisions d on d.id = c.subdivision_id
         ) as chunk
         where similarity >= $2 order by similarity desc limit $3`,
        [JSON.stringify(embedding), options.minSimilarity, options.limit],
      );
      return rows;
    });
  }

  async findPending(): Promise<RuleArticle[]> {
    return this.transact(async (db) => {
      const { rows } = await db.query<RuleArticle>(`select ${ARTICLE} from public.rule_articles where status = 'pending' order by id`);
      return rows;
    });
  }

  async saveChunks(id: RuleArticleId, version: number, chunks: RuleChunk[]): Promise<void> {
    await this.transact(async (db) => {
      // The update locks the row: of two at once, the second waits here and then finds it indexed or changed (R-05).
      await db.query(
        `with article as (
           update public.rule_articles set status = 'indexed' where id = $1 and status = 'pending' and version = $4 returning id, subdivision_id
         )
         insert into public.rule_chunks (article_id, subdivision_id, position, content, embedding)
         select article.id, article.subdivision_id, chunk.position - 1, chunk.content, chunk.embedding::extensions.vector
         from article, unnest($2::text[], $3::text[]) with ordinality as chunk (content, embedding, position)`,
        [id, chunks.map((chunk) => chunk.content), chunks.map((chunk) => JSON.stringify(chunk.embedding)), version],
      );
    });
  }
}

async function insertAudit(db: Queryable, { id, actorId, occurredAt, action, subdivisionId, ...details }: RuleAuditEntry): Promise<void> {
  await db.query(
    `insert into public.audit_entries (id, actor_id, occurred_at, action, subdivision_id, details)
     values ($1, $2, $3, $4, $5, $6)`,
    [id, actorId, occurredAt, action, subdivisionId, details],
  );
}
