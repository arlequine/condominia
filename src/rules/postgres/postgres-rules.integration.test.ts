// Runs the rules contract against Postgres, plus what only a real database can show.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, onTestFinished, test } from "vitest";
import type { AuditEntryId, ResidentialId, SectionId, SubdivisionId, SubdivisionLocation, UserId } from "../../catalog/types.ts";
import { asUser, poolTransact } from "../../postgres/database.ts";
import type { Queryable } from "../../postgres/test-support.ts";
import { deleteResidential, emptyDatabase, insertScope, insertSection, localPool, readAudit, seededDatabase } from "../../postgres/test-support.ts";
import { FakeEmbedder } from "../in-memory/fake-embedder.ts";
import { searchRules } from "../search-rules.ts";
import { describeRulesRepositoryContract } from "../rules-repository.contract.ts";
import type { RuleArticle, RuleArticleId, RuleAuditEntry, RulebookId } from "../types.ts";
import { PostgresRules } from "./postgres-rules.ts";

async function insertSubdivision(db: Queryable, { subdivisionId, sectionId, residentialId }: SubdivisionLocation, name: string = randomUUID()): Promise<void> {
  await insertSection(db, sectionId, residentialId);
  await db.query("insert into public.subdivisions (id, section_id, name, normalized_name) values ($1, $2, $3, $3)", [subdivisionId, sectionId, name]);
}

async function insertRulebook(db: Queryable, { subdivisionId }: SubdivisionLocation): Promise<RulebookId> {
  const { rows } = await db.query("insert into public.rulebooks (subdivision_id, name, normalized_name) values ($1, 'Interno', 'INTERNO') returning id", [
    subdivisionId,
  ]);
  return rows[0].id;
}

describeRulesRepositoryContract("PostgresRules under RLS", async (admin) => {
  const { client, transact } = await emptyDatabase();
  return {
    repo: new PostgresRules(asUser(transact, admin)),
    addSubdivision: async (location, name) => {
      await insertSubdivision(client, location, name);
      await insertScope(client, admin, location.residentialId);
    },
    auditEntries: () => readAudit<RuleAuditEntry>(client),
    chunksOf: async (id) => {
      const { rows } = await client.query("select content from public.rule_chunks where article_id = $1 order by position", [id]);
      return rows.map((row) => row.content);
    },
  };
});

describe("PostgresRules · all or nothing (R-03)", () => {
  test("if the audit entry cannot be saved, neither is the article, and it is not taken for a repeated title", async () => {
    const id = <T extends string>() => randomUUID() as string as T;
    const { client, transact } = await emptyDatabase();
    const location = { subdivisionId: id<SubdivisionId>(), sectionId: id<SectionId>(), residentialId: id<ResidentialId>() };
    await insertSubdivision(client, location);
    const admin = id<UserId>();
    await insertScope(client, admin, location.residentialId);
    const repo = new PostgresRules(asUser(transact, admin));

    const article: RuleArticle = {
      id: id<RuleArticleId>(),
      rulebookId: await insertRulebook(client, location),
      subdivisionId: location.subdivisionId,
      title: "Ruido",
      normalizedTitle: "RUIDO",
      body: "Texto",
      version: 1,
      status: "pending",
    };
    // RLS rejects an entry in the name of someone else (RNF-05 A-06).
    const forged = {
      id: id<AuditEntryId>(),
      actorId: id<UserId>(),
      occurredAt: new Date(),
      action: "RULE_ARTICLE_PUBLISHED",
      subdivisionId: location.subdivisionId,
      title: "Ruido",
    } as const;
    await assert.rejects(repo.save(article, forged), { code: "42501" });
    assert.equal(await repo.findByNormalizedTitle(article.rulebookId, "RUIDO"), null);

    const rulebook = { id: id<RulebookId>(), subdivisionId: location.subdivisionId, name: "Obras", normalizedName: "OBRAS" };
    await assert.rejects(repo.saveRulebook(rulebook, { ...forged, action: "RULEBOOK_CREATED", name: "Obras" }), { code: "42501" });
    assert.equal(await repo.findRulebook(rulebook.id), null);

    // An article that is there already: neither its text nor its chunks change without the audit entry.
    const { title: _, ...entry } = forged;
    assert.ok((await repo.save(article, { ...entry, id: id<AuditEntryId>(), actorId: admin, title: "Ruido" })).ok);
    await repo.saveChunks(article.id, 1, [{ content: "Texto", embedding: Array.from({ length: 1024 }, () => 1) }]);
    const before = await repo.findArticle(article.id);
    await assert.rejects(repo.saveEdit({ ...article, body: "Otro", version: 2 }, { ...forged, action: "RULE_ARTICLE_EDITED" }), { code: "42501" });
    await assert.rejects(repo.saveWithdrawal(article.id, 1, { ...forged, action: "RULE_ARTICLE_WITHDRAWN" }), { code: "42501" });
    assert.deepEqual(await repo.findArticle(article.id), before);
    assert.equal((await client.query("select 1 from public.rule_chunks")).rowCount, 1);
  });
});

describe("PostgresRules · indexing (R-05)", () => {
  const ARTICLE = randomUUID() as string as RuleArticleId;
  const vector = Array.from({ length: 1024 }, (_, i) => (i === 0 ? 1 : 0));

  async function insertPending(db: Queryable, location: SubdivisionLocation): Promise<void> {
    await insertSubdivision(db, location);
    await db.query(
      "insert into public.rule_articles (id, rulebook_id, subdivision_id, title, normalized_title, body) values ($1, $2, $3, 'Ruido', 'RUIDO', 'Texto')",
      [ARTICLE, await insertRulebook(db, location), location.subdivisionId],
    );
  }
  const newLocation = (): SubdivisionLocation => ({
    subdivisionId: randomUUID() as string as SubdivisionId,
    sectionId: randomUUID() as string as SectionId,
    residentialId: randomUUID() as string as ResidentialId,
  });

  test("if a chunk cannot be saved, none is and the article stays pending", async () => {
    const { client, transact } = await emptyDatabase();
    await insertPending(client, newLocation());
    const repo = new PostgresRules(transact);
    await assert.rejects(
      repo.saveChunks(ARTICLE, 1, [
        { content: "a", embedding: vector },
        { content: "b", embedding: [1, 2] },
      ]),
      { code: "22000" },
    );
    assert.deepEqual(
      (await repo.findPending()).map((article) => article.id),
      [ARTICLE],
    );
    assert.equal((await client.query("select 1 from public.rule_chunks")).rowCount, 0);
  });

  // Several connections and real commits: the rolled-back transaction of the other tests would hide the race.
  async function committed() {
    const pool = localPool();
    const location = newLocation();
    onTestFinished(async () => {
      await deleteResidential(pool, location.residentialId);
      await pool.end();
    });
    await insertPending(pool, location);
    const repo = new PostgresRules(poolTransact(pool));
    const chunks = ["a", "b", "c"].map((content) => ({ content, embedding: vector }));
    const saved = async () => {
      const { rows } = await pool.query("select content from public.rule_chunks where article_id = $1 order by position", [ARTICLE]);
      return rows.map((row) => row.content);
    };
    return { location, repo, chunks, saved };
  }

  test("indexed several times at once, its chunks are saved once", async () => {
    const { repo, chunks, saved } = await committed();
    await Promise.all(Array.from({ length: 5 }, () => repo.saveChunks(ARTICLE, 1, chunks)));
    assert.deepEqual(await saved(), ["a", "b", "c"]);
  });

  test("edited or withdrawn while it is indexed, whoever comes first, the old chunks are not found (R-05)", async () => {
    const { location, repo, chunks, saved } = await committed();
    const audit = (action: "RULE_ARTICLE_EDITED" | "RULE_ARTICLE_WITHDRAWN"): RuleAuditEntry => ({
      id: randomUUID() as string as AuditEntryId,
      actorId: randomUUID() as string as UserId,
      occurredAt: new Date(),
      action,
      subdivisionId: location.subdivisionId,
      title: "Ruido",
    });
    let article = (await repo.findArticle(ARTICLE))!;
    for (let round = 0; round < 20; round++) {
      const next = { ...article, body: `Texto ${round}`, version: article.version + 1 };
      const index = () => repo.saveChunks(ARTICLE, article.version, chunks);
      const edit = () => repo.saveEdit(next, audit("RULE_ARTICLE_EDITED"));
      await Promise.all(round % 2 === 0 ? [index(), edit()] : [edit(), index()]);
      assert.deepEqual(await repo.findArticle(ARTICLE), { ...next, status: "pending" });
      assert.deepEqual(await saved(), []);
      article = next;
    }
    await Promise.all([repo.saveChunks(ARTICLE, article.version, chunks), repo.saveWithdrawal(ARTICLE, article.version, audit("RULE_ARTICLE_WITHDRAWN"))]);
    assert.equal(await repo.findArticle(ARTICLE), null);
    assert.deepEqual(await saved(), []);
  });
});

// Who finds what depends on RLS, so these scenarios run here and not on the in-memory version.
describe("HU-12 · aislamiento, con los datos de prueba", () => {
  const VALLE_REAL = ["Las Lomas", "Los Robles", "Los Sauces"];
  const QUESTION = "¿Puedo tener un perro?";
  const similar = (similarity: number): number[] => [similarity, Math.sqrt(1 - similarity ** 2), ...Array<number>(1022).fill(0)];

  async function world() {
    const { client, transact } = await seededDatabase();
    const publish = async (residential: string, subdivision: string, similarities: number[]) => {
      const { rows } = await client.query(
        `with place as (
           select d.id, r.name || ' / ' || d.name as name
           from public.subdivisions d join public.sections s on s.id = d.section_id join public.residentials r on r.id = s.residential_id
           where r.name = $1 and d.name = $2
         ), book as (
           insert into public.rulebooks (subdivision_id, name, normalized_name) select id, 'Prueba', gen_random_uuid()::text from place returning id
         )
         insert into public.rule_articles (rulebook_id, subdivision_id, title, normalized_title, body)
         select book.id, place.id, place.name, 'X', 'Texto' from place, book returning id`,
        [residential, subdivision],
      );
      assert.equal(rows.length, 1);
      await new PostgresRules(transact).saveChunks(
        rows[0].id,
        1,
        similarities.map((s) => ({ content: String(s), embedding: similar(s) })),
      );
    };
    const search = async (email: string) => {
      const { rows } = await client.query("select id from auth.users where email = $1", [email]);
      const embedder = new FakeEmbedder();
      embedder.vectors.set(QUESTION, similar(1));
      const result = await searchRules({ question: QUESTION }, { repo: new PostgresRules(asUser(transact, rows[0].id)), embedder });
      assert.ok(result.ok);
      return result.value;
    };
    const titles = async (email: string) => (await search(email)).map((match) => match.title).sort();
    return { publish, search, titles };
  }

  test("Escenario 2: reglamento de otra privada", async () => {
    const { publish, titles } = await world();
    await publish("Lago Azul", "Los Robles", [1]);
    await publish("Valle Real", "Las Lomas", [1]);
    assert.deepEqual(await titles("ana@valle-real.example"), []);
    assert.deepEqual(await titles("cira@lago-azul.example"), ["Lago Azul / Los Robles"]);
  });

  test("Escenario 4: lo ajeno no desplaza a lo propio", async () => {
    const { publish, search } = await world();
    await publish("Lago Azul", "Los Robles", Array<number>(10).fill(1));
    const own = [0.95, 0.94, 0.93, 0.92, 0.91];
    await publish("Valle Real", "Los Robles", own);
    assert.deepEqual(
      (await search("ana@valle-real.example")).map((match) => Number(match.text)),
      own,
    );
  });

  test("Escenario 5: cada rol busca en lo que ve", async () => {
    const { publish, titles } = await world();
    for (const subdivision of VALLE_REAL) await publish("Valle Real", subdivision, [1]);
    await publish("Lago Azul", "Los Robles", [1]);
    assert.deepEqual(await titles("ana@valle-real.example"), ["Valle Real / Los Robles"]);
    assert.deepEqual(await titles("gus@valle-real.example"), ["Valle Real / Las Lomas", "Valle Real / Los Robles"]);
    assert.deepEqual(await titles("admin@valle-real.example"), VALLE_REAL.map((name) => `Valle Real / ${name}`).sort());
    assert.deepEqual(await titles("dan@valle-real.example"), []);
  });
});
