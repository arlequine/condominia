// Contract for the rules repository (spec HU-12 §5). Written once against the port and run against every adapter.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, test } from "vitest";
import { err, ok } from "../catalog/types.ts";
import type { AuditEntryId, ResidentialId, SectionId, SubdivisionId, SubdivisionLocation, UserId } from "../catalog/types.ts";
import type { RuleArticleRepository, RulebookRepository, RuleSearch } from "./ports.ts";
import type { RuleArticle, RuleArticleId, RuleAuditEntry, Rulebook, RulebookId, RuleChunk } from "./types.ts";

/** What each adapter provides for the admin who acts: the repository under test, plus setup and inspection outside the port. */
export interface RulesFixture {
  repo: RulebookRepository & RuleArticleRepository & RuleSearch;
  addSubdivision(location: SubdivisionLocation, name: string): Promise<void>;
  auditEntries(): Promise<RuleAuditEntry[]>;
  /** The contents of the chunks of an article, in order. */
  chunksOf(id: RuleArticleId): Promise<string[]>;
}

const id = <T extends string>() => randomUUID() as string as T;

const ACTOR = id<UserId>();
const ROBLES: SubdivisionLocation = { subdivisionId: id<SubdivisionId>(), sectionId: id<SectionId>(), residentialId: id<ResidentialId>() };
const LOMAS: SubdivisionLocation = { ...ROBLES, subdivisionId: id<SubdivisionId>() };

const bookIn = ({ subdivisionId }: SubdivisionLocation, name: string): Rulebook => ({
  id: id<RulebookId>(),
  subdivisionId,
  name,
  normalizedName: name.toUpperCase(),
});
const INTERNO = bookIn(ROBLES, "Interno");
const COMUNES = bookIn(ROBLES, "Comunes");
const INTERNO_LOMAS = bookIn(LOMAS, "Interno");

const created = (rulebook: Rulebook): RuleAuditEntry => ({
  id: id<AuditEntryId>(),
  actorId: ACTOR,
  occurredAt: new Date("2026-12-08T09:00:00"),
  action: "RULEBOOK_CREATED",
  subdivisionId: rulebook.subdivisionId,
  name: rulebook.name,
});

const articleIn = (rulebook: Rulebook): RuleArticle => ({
  id: id<RuleArticleId>(),
  rulebookId: rulebook.id,
  subdivisionId: rulebook.subdivisionId,
  title: "Mascotas",
  normalizedTitle: "MASCOTAS",
  body: "Solo perros pequeños.\n\nCon correa.",
  version: 1,
  status: "pending",
});

const published = (article: RuleArticle): RuleAuditEntry => ({
  id: id<AuditEntryId>(),
  actorId: ACTOR,
  occurredAt: new Date("2026-12-08T10:00:00"),
  action: "RULE_ARTICLE_PUBLISHED",
  subdivisionId: article.subdivisionId,
  title: article.title,
});

/** A vector whose cosine similarity to `similar(1)` is the one given. */
const similar = (similarity: number): number[] => [similarity, Math.sqrt(1 - similarity ** 2), ...Array<number>(1022).fill(0)];
const chunk = (content: string, similarity = 1): RuleChunk => ({ content, embedding: similar(similarity) });

export function describeRulesRepositoryContract(adapter: string, makeFixture: (actor: UserId) => Promise<RulesFixture>): void {
  async function emptySubdivisions() {
    const fixture = await makeFixture(ACTOR);
    await fixture.addSubdivision(ROBLES, "Los Robles");
    await fixture.addSubdivision(LOMAS, "Las Lomas");
    return fixture;
  }

  async function setUp() {
    const fixture = await emptySubdivisions();
    for (const rulebook of [INTERNO, COMUNES, INTERNO_LOMAS]) {
      assert.deepEqual(await fixture.repo.saveRulebook(rulebook, created(rulebook)), ok(undefined));
    }
    return fixture;
  }

  describe(`${adapter} · RulebookRepository contract`, () => {
    test("a saved rulebook is found by its id and by its name, and leaves exactly its audit entry (R-03)", async () => {
      const { repo, auditEntries } = await emptySubdivisions();
      const audit = created(INTERNO);
      assert.deepEqual(await repo.saveRulebook(INTERNO, audit), ok(undefined));
      assert.deepEqual(await repo.findRulebook(INTERNO.id), INTERNO);
      assert.deepEqual(await repo.findRulebookByName(ROBLES.subdivisionId, "INTERNO"), INTERNO);
      assert.deepEqual(await auditEntries(), [audit]);
    });

    test("an unknown rulebook is not found", async () => {
      const { repo } = await setUp();
      assert.equal(await repo.findRulebook(id<RulebookId>()), null);
      assert.equal(await repo.findRulebook("ghost" as RulebookId), null);
      assert.equal(await repo.findRulebookByName(LOMAS.subdivisionId, "COMUNES"), null);
    });

    test("a repeated name is a conflict that saves nothing, audit included (R-03, R-14)", async () => {
      const { repo, auditEntries } = await setUp();
      const before = await auditEntries();
      const duplicate = bookIn(ROBLES, "Interno");
      assert.deepEqual(await repo.saveRulebook(duplicate, created(duplicate)), err({ conflict: true }));
      assert.equal(await repo.findRulebook(duplicate.id), null);
      assert.deepEqual(await auditEntries(), before);
    });
  });

  describe(`${adapter} · RuleArticleRepository contract`, () => {
    test("findSubdivision returns where it sits, or null if it does not exist", async () => {
      const { repo } = await setUp();
      assert.deepEqual(await repo.findSubdivision(LOMAS.subdivisionId), LOMAS);
      assert.equal(await repo.findSubdivision(id<SubdivisionId>()), null);
      assert.equal(await repo.findSubdivision("ghost" as SubdivisionId), null);
    });

    test("a saved article is found by its normalized title, with every field, and leaves exactly its audit entry (R-03)", async () => {
      const { repo, auditEntries } = await setUp();
      const before = await auditEntries();
      const article = articleIn(INTERNO);
      const audit = published(article);
      assert.deepEqual(await repo.save(article, audit), ok(undefined));
      assert.deepEqual(await repo.findByNormalizedTitle(INTERNO.id, "MASCOTAS"), article);
      assert.deepEqual(await auditEntries(), [...before, audit]);
    });

    test("a repeated title is a conflict that saves nothing, audit included (R-01, R-03)", async () => {
      const { repo, auditEntries } = await setUp();
      const article = articleIn(INTERNO);
      await repo.save(article, published(article));
      const before = await auditEntries();
      const duplicate = articleIn(INTERNO);
      assert.deepEqual(await repo.save(duplicate, published(duplicate)), err({ conflict: true }));
      assert.deepEqual(await repo.findByNormalizedTitle(INTERNO.id, "MASCOTAS"), article);
      assert.deepEqual(await auditEntries(), before);
    });

    test("titles are looked up, and unique, within their rulebook (R-01)", async () => {
      const { repo } = await setUp();
      const article = articleIn(INTERNO);
      await repo.save(article, published(article));
      assert.equal(await repo.findByNormalizedTitle(COMUNES.id, "MASCOTAS"), null);
      const other = articleIn(COMUNES);
      assert.deepEqual(await repo.save(other, published(other)), ok(undefined));
    });

    test("an article is pending until its chunks are saved, and they keep their order (R-04, R-05)", async () => {
      const { repo, chunksOf } = await setUp();
      const article = articleIn(INTERNO);
      const other = articleIn(COMUNES);
      assert.deepEqual(await repo.findPending(), []);
      await repo.save(article, published(article));
      await repo.save(other, published(other));
      assert.deepEqual(new Set(await repo.findPending()), new Set([article, other]));

      await repo.saveChunks(article.id, 1, [chunk("uno"), chunk("dos"), chunk("tres")]);
      assert.deepEqual(await repo.findPending(), [other]);
      assert.deepEqual(await repo.findByNormalizedTitle(INTERNO.id, "MASCOTAS"), { ...article, status: "indexed" });
      assert.deepEqual(await chunksOf(article.id), ["uno", "dos", "tres"]);
    });

    test("the chunks of an indexed article stay as they are (R-05)", async () => {
      const { repo, chunksOf } = await setUp();
      const article = articleIn(INTERNO);
      await repo.save(article, published(article));
      await repo.saveChunks(article.id, 1, [chunk("uno")]);
      await repo.saveChunks(article.id, 1, [chunk("otro"), chunk("más")]);
      assert.deepEqual(await chunksOf(article.id), ["uno"]);
    });

    test("the chunks of another version are discarded, and the article stays pending (R-05)", async () => {
      const { repo, chunksOf } = await setUp();
      const article = articleIn(INTERNO);
      await repo.save(article, published(article));
      await repo.saveChunks(article.id, 2, [chunk("otra")]);
      assert.deepEqual(await chunksOf(article.id), []);
      assert.deepEqual(await repo.findPending(), [article]);
    });
  });

  describe(`${adapter} · changing articles contract`, () => {
    const edited = (article: RuleArticle, changes: Partial<RuleArticle> = {}): RuleArticle => ({
      ...article,
      title: "Animales",
      normalizedTitle: "ANIMALES",
      body: "Nuevo",
      version: article.version + 1,
      status: "pending",
      ...changes,
    });
    const audited = (article: RuleArticle, action: "RULE_ARTICLE_EDITED" | "RULE_ARTICLE_WITHDRAWN"): RuleAuditEntry => ({
      id: id<AuditEntryId>(),
      actorId: ACTOR,
      occurredAt: new Date("2026-12-08T11:00:00"),
      action,
      subdivisionId: article.subdivisionId,
      title: article.title,
    });

    /** "Mascotas" and, in the same rulebook, "Ruido", both indexed. */
    async function indexedPair() {
      const fixture = await setUp();
      const article = articleIn(INTERNO);
      const other = { ...articleIn(INTERNO), title: "Ruido", normalizedTitle: "RUIDO" };
      for (const a of [article, other]) {
        await fixture.repo.save(a, published(a));
        await fixture.repo.saveChunks(a.id, 1, [chunk(`de ${a.title}`)]);
      }
      return { ...fixture, article, other, before: await fixture.auditEntries() };
    }

    test("an article is found by its id, unless it does not exist", async () => {
      const { repo, article } = await indexedPair();
      assert.deepEqual(await repo.findArticle(article.id), { ...article, status: "indexed" });
      assert.equal(await repo.findArticle(id<RuleArticleId>()), null);
      assert.equal(await repo.findArticle("ghost" as RuleArticleId), null);
    });

    test("an edit replaces the article, removes only its chunks and leaves exactly its audit entry (R-03, R-16)", async () => {
      const { repo, article, other, before, auditEntries, chunksOf } = await indexedPair();
      const next = edited(article);
      const audit = audited(next, "RULE_ARTICLE_EDITED");
      assert.deepEqual(await repo.saveEdit(next, audit), ok(undefined));
      assert.deepEqual(await repo.findArticle(article.id), next);
      assert.deepEqual(await repo.findPending(), [next]);
      assert.deepEqual([await chunksOf(article.id), await chunksOf(other.id)], [[], ["de Ruido"]]);
      assert.deepEqual(await auditEntries(), [...before, audit]);

      await repo.saveChunks(article.id, 2, [chunk("nuevo")]);
      assert.deepEqual(await chunksOf(article.id), ["nuevo"]);
    });

    test("an edit of a version that is not the current one changes nothing (R-17)", async () => {
      const { repo, article, before, auditEntries, chunksOf } = await indexedPair();
      const late = edited(article, { version: 3 });
      assert.deepEqual(await repo.saveEdit(late, audited(late, "RULE_ARTICLE_EDITED")), err({ conflict: "version" }));
      assert.deepEqual(await repo.findArticle(article.id), { ...article, status: "indexed" });
      assert.deepEqual(await chunksOf(article.id), ["de Mascotas"]);
      assert.deepEqual(await auditEntries(), before);
    });

    test("an edit that repeats a title changes nothing, but it can keep its own (R-01)", async () => {
      const { repo, article, before, auditEntries, chunksOf } = await indexedPair();
      const repeated = edited(article, { title: "ruido", normalizedTitle: "RUIDO" });
      assert.deepEqual(await repo.saveEdit(repeated, audited(repeated, "RULE_ARTICLE_EDITED")), err({ conflict: "title" }));
      assert.deepEqual(await chunksOf(article.id), ["de Mascotas"]);
      assert.deepEqual(await auditEntries(), before);
      const same = edited(article, { title: article.title, normalizedTitle: article.normalizedTitle });
      assert.deepEqual(await repo.saveEdit(same, audited(same, "RULE_ARTICLE_EDITED")), ok(undefined));
    });

    test("a withdrawn article is not found in any way, and leaves its title free (R-18)", async () => {
      const { repo, article, other, before, auditEntries, chunksOf } = await indexedPair();
      const audit = audited(article, "RULE_ARTICLE_WITHDRAWN");
      assert.deepEqual(await repo.saveWithdrawal(article.id, 1, audit), ok(undefined));
      assert.equal(await repo.findArticle(article.id), null);
      assert.equal(await repo.findByNormalizedTitle(INTERNO.id, "MASCOTAS"), null);
      assert.deepEqual(await repo.findPending(), []);
      assert.deepEqual([await chunksOf(article.id), await chunksOf(other.id)], [[], ["de Ruido"]]);
      assert.deepEqual(await auditEntries(), [...before, audit]);

      const again = edited(article);
      assert.deepEqual(await repo.saveEdit(again, audited(again, "RULE_ARTICLE_EDITED")), err({ conflict: "version" }));
      assert.deepEqual(await repo.saveWithdrawal(article.id, 1, audited(article, "RULE_ARTICLE_WITHDRAWN")), err({ conflict: "version" }));
      await repo.saveChunks(article.id, 1, [chunk("tarde")]);
      assert.deepEqual(await chunksOf(article.id), []);
      assert.deepEqual(await auditEntries(), [...before, audit]);

      const successor = articleIn(INTERNO);
      assert.deepEqual(await repo.save(successor, published(successor)), ok(undefined));
    });

    test("a withdrawal of a version that is not the current one changes nothing (R-17)", async () => {
      const { repo, article, before, auditEntries, chunksOf } = await indexedPair();
      assert.deepEqual(await repo.saveWithdrawal(article.id, 2, audited(article, "RULE_ARTICLE_WITHDRAWN")), err({ conflict: "version" }));
      assert.deepEqual(await repo.findArticle(article.id), { ...article, status: "indexed" });
      assert.deepEqual(await chunksOf(article.id), ["de Mascotas"]);
      assert.deepEqual(await auditEntries(), before);
    });
  });

  describe(`${adapter} · RuleSearch contract`, () => {
    async function indexed() {
      const { repo } = await setUp();
      for (const [rulebook, chunks] of [
        [INTERNO, [chunk("a", 0.5), chunk("b", 0.9)]],
        [INTERNO_LOMAS, [chunk("c", 0.7), chunk("d", -1)]],
      ] as const) {
        const article = articleIn(rulebook);
        await repo.save(article, published(article));
        await repo.saveChunks(article.id, 1, [...chunks]);
      }
      return repo;
    }
    const texts = async (repo: RuleSearch, options: { minSimilarity: number; limit: number }) =>
      (await repo.findClosest(similar(1), options)).map((match) => match.text);

    test("the closest come first, whatever their article (R-08)", async () => {
      assert.deepEqual(await texts(await indexed(), { minSimilarity: -1.1, limit: 9 }), ["b", "c", "a", "d"]);
    });

    test("there are at most as many as asked, and none below the minimum (R-08)", async () => {
      const repo = await indexed();
      assert.deepEqual(await texts(repo, { minSimilarity: -1.1, limit: 2 }), ["b", "c"]);
      assert.deepEqual(await texts(repo, { minSimilarity: 0.6, limit: 9 }), ["b", "c"]);
      assert.deepEqual(await texts(repo, { minSimilarity: 0.95, limit: 9 }), []);
    });

    test("each match says where it comes from", async () => {
      const { repo } = await setUp();
      const article = articleIn(INTERNO_LOMAS);
      await repo.save(article, published(article));
      await repo.saveChunks(article.id, 1, [chunk("a", 1)]);
      assert.deepEqual(await repo.findClosest(similar(1), { minSimilarity: 0, limit: 1 }), [
        { articleId: article.id, title: "Mascotas", rulebook: "Interno", subdivision: "Las Lomas", text: "a", similarity: 1 },
      ]);
    });
  });
}
