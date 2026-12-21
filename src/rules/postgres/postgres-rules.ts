// Postgres adapter for the rules port (spec HU-12 §5). Schema: supabase/migrations/*_rules.sql.
import { and, desc, eq, gte, ne, sql } from "drizzle-orm";
import { selectSubdivision } from "../../catalog/postgres/postgres-catalog.ts";
import { err, ok } from "../../catalog/types.ts";
import type { Result, SubdivisionId, SubdivisionLocation } from "../../catalog/types.ts";
import { isUuid, violatesUnique } from "../../postgres/database.ts";
import type { Database, Transact } from "../../postgres/database.ts";
import { auditEntries, ruleArticles, rulebooks, ruleChunks, subdivisions } from "../../postgres/schema.ts";
import type { RuleArticleRepository, RulebookRepository, RuleSearch } from "../ports.ts";
import type { RuleArticle, RuleArticleId, RuleAuditEntry, Rulebook, RulebookId, RuleChunk, RuleMatch } from "../types.ts";

const TITLE_KEY = "rule_articles_title_key";
const inForce = ne(ruleArticles.status, "withdrawn");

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
      const [rulebook] = await db.select().from(rulebooks).where(eq(rulebooks.id, id));
      return rulebook ?? null;
    });
  }

  async findRulebookByName(subdivisionId: SubdivisionId, normalizedName: string): Promise<Rulebook | null> {
    return this.transact(async (db) => {
      const [rulebook] = await db
        .select()
        .from(rulebooks)
        .where(and(eq(rulebooks.subdivisionId, subdivisionId), eq(rulebooks.normalizedName, normalizedName)));
      return rulebook ?? null;
    });
  }

  async saveRulebook(rulebook: Rulebook, audit: RuleAuditEntry): Promise<Result<void, { conflict: true }>> {
    return this.saveUnlessRepeated("rulebooks_subdivision_id_normalized_name_key", audit, (db) => db.insert(rulebooks).values(rulebook));
  }

  async findArticle(id: RuleArticleId): Promise<RuleArticle | null> {
    if (!isUuid(id)) return null;
    return this.transact(async (db) => {
      const [article] = await db
        .select()
        .from(ruleArticles)
        .where(and(eq(ruleArticles.id, id), inForce));
      return article ?? null;
    });
  }

  async findByNormalizedTitle(rulebookId: RulebookId, normalizedTitle: string): Promise<RuleArticle | null> {
    return this.transact(async (db) => {
      const [article] = await db
        .select()
        .from(ruleArticles)
        .where(and(eq(ruleArticles.rulebookId, rulebookId), eq(ruleArticles.normalizedTitle, normalizedTitle), inForce));
      return article ?? null;
    });
  }

  async save(article: RuleArticle, audit: RuleAuditEntry): Promise<Result<void, { conflict: true }>> {
    // No version or status: every article starts pending at version 1, and the app role cannot choose others.
    // Not db.insert: it names every column, also those two.
    const { id, rulebookId, subdivisionId, title, normalizedTitle, body } = article;
    return this.saveUnlessRepeated(TITLE_KEY, audit, (db) =>
      db.execute(
        sql`insert into public.rule_articles (id, rulebook_id, subdivision_id, title, normalized_title, body)
            values (${id}, ${rulebookId}, ${subdivisionId}, ${title}, ${normalizedTitle}, ${body})`,
      ),
    );
  }

  async saveEdit(article: RuleArticle, audit: RuleAuditEntry): Promise<Result<void, { conflict: "version" | "title" }>> {
    const { id, version, title, normalizedTitle, body } = article;
    try {
      return await this.change(id, version - 1, audit, { title, normalizedTitle, body, version, status: "pending" });
    } catch (error) {
      if (violatesUnique(error, TITLE_KEY)) return err({ conflict: "title" });
      throw error;
    }
  }

  async saveWithdrawal(id: RuleArticleId, version: number, audit: RuleAuditEntry): Promise<Result<void, { conflict: "version" }>> {
    return this.change(id, version, audit, { status: "withdrawn" });
  }

  /** The change, the chunks that no longer say what the article says, and the audit entry: all or nothing (R-03, R-16). */
  private change(id: RuleArticleId, version: number, audit: RuleAuditEntry, changes: Partial<RuleArticle>): Promise<Result<void, { conflict: "version" }>> {
    return this.transact(async (db) => {
      // First of all, because it locks the row: if it is being indexed, either its chunks are already there to be
      // deleted below, or they will find another version and be discarded (R-05).
      const { rowCount } = await db
        .update(ruleArticles)
        .set(changes)
        .where(and(eq(ruleArticles.id, id), eq(ruleArticles.version, version), inForce));
      if (rowCount === 0) return err({ conflict: "version" });
      await db.delete(ruleChunks).where(eq(ruleChunks.articleId, id));
      await insertAudit(db, audit);
      return ok(undefined);
    });
  }

  /** What is saved and its audit entry: both or neither (R-03). */
  private async saveUnlessRepeated(
    constraint: string,
    audit: RuleAuditEntry,
    insert: (db: Database) => Promise<unknown>,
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
      // <=> is the cosine distance: 1 - similarity. Its schema is named because the operator is not in the search_path of the app.
      const similarity = sql<number>`1 - (${ruleChunks.embedding} operator(extensions.<=>) ${JSON.stringify(embedding)}::extensions.vector)`;
      const chunk = db
        .select({
          articleId: ruleChunks.articleId,
          title: ruleArticles.title,
          rulebook: sql<string>`${rulebooks.name}`.as("rulebook"),
          subdivision: sql<string>`${subdivisions.name}`.as("subdivision"),
          text: ruleChunks.content,
          similarity: similarity.as("similarity"),
        })
        .from(ruleChunks)
        .innerJoin(ruleArticles, eq(ruleArticles.id, ruleChunks.articleId))
        .innerJoin(rulebooks, eq(rulebooks.id, ruleArticles.rulebookId))
        .innerJoin(subdivisions, eq(subdivisions.id, ruleChunks.subdivisionId))
        .as("chunk");
      return db.select().from(chunk).where(gte(chunk.similarity, options.minSimilarity)).orderBy(desc(chunk.similarity)).limit(options.limit);
    });
  }

  async findPending(): Promise<RuleArticle[]> {
    return this.transact(async (db) => {
      return db.select().from(ruleArticles).where(eq(ruleArticles.status, "pending")).orderBy(ruleArticles.id);
    });
  }

  async saveChunks(id: RuleArticleId, version: number, chunks: RuleChunk[]): Promise<void> {
    await this.transact(async (db) => {
      // The update locks the row: of two at once, the second waits here and then finds it indexed or changed (R-05).
      const [article] = await db
        .update(ruleArticles)
        .set({ status: "indexed" })
        .where(and(eq(ruleArticles.id, id), eq(ruleArticles.status, "pending"), eq(ruleArticles.version, version)))
        .returning({ subdivisionId: ruleArticles.subdivisionId });
      if (article === undefined) return;
      await db.insert(ruleChunks).values(chunks.map((chunk, position) => ({ articleId: id, ...article, position, ...chunk })));
    });
  }
}

async function insertAudit(db: Database, { id, actorId, occurredAt, action, subdivisionId, ...details }: RuleAuditEntry): Promise<void> {
  await db.insert(auditEntries).values({ id, actorId, occurredAt, action, subdivisionId, details });
}
