// Indexing (specs/hu-12-reglamento.md, R-04 to R-06), beyond what its scenarios show.
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { FixedClock } from "../catalog/in-memory/in-memory-catalog.ts";
import type { Actor, ResidentialId, SectionId, SubdivisionId, SubdivisionLocation, UserId } from "../catalog/types.ts";
import { FakeEmbedder } from "./in-memory/fake-embedder.ts";
import { InMemoryRules, SequentialRuleIds } from "./in-memory/in-memory-rules.ts";
import { indexPendingArticles } from "./index-pending-articles.ts";
import { publishAndIndex } from "./publish-and-index.ts";
import { publishArticle } from "./publish-article.ts";
import type { RulebookId } from "./types.ts";

const ROBLES = { subdivisionId: "robles" as SubdivisionId, sectionId: "norte" as SectionId, residentialId: "uno" as ResidentialId };
const CEDROS = { subdivisionId: "cedros" as SubdivisionId, sectionId: "este" as SectionId, residentialId: "dos" as ResidentialId };
const adminOf = ({ residentialId }: SubdivisionLocation): Actor => ({
  id: `admin of ${residentialId}` as UserId,
  role: "admin",
  scopes: [{ kind: "residential", id: residentialId }],
});

const rulebookOf = (id: SubdivisionId) => `rules of ${id}` as RulebookId;

function world() {
  const repo = new InMemoryRules();
  repo.addSubdivision(ROBLES);
  repo.addSubdivision(CEDROS);
  for (const { subdivisionId } of [ROBLES, CEDROS])
    repo.addRulebook({ id: rulebookOf(subdivisionId), subdivisionId, name: "Interno", normalizedName: "INTERNO" });
  const embedder = new FakeEmbedder();
  const deps = { repo, embedder, ids: new SequentialRuleIds(), clock: new FixedClock(new Date("2026-12-08T10:00:00")) };
  const article = (title: string, at = ROBLES, body = "Texto") => ({ actor: adminOf(at), rulebookId: rulebookOf(at.subdivisionId), title, body });
  const statuses = () => repo.articles().map(({ title, status }) => `${title} ${status}`);
  return { repo, embedder, deps, article, statuses };
}

describe("indexPendingArticles", () => {
  test("each chunk is saved with the embedding of its text and the title (R-06)", async () => {
    const { repo, embedder, deps, article } = world();
    const [first, second] = ["a".repeat(900), "b".repeat(900)];
    const saved = await publishArticle(article("Mascotas", ROBLES, `${first}\n\n${second}`), deps);
    assert.ok(saved.ok);
    assert.deepEqual(await indexPendingArticles({ actor: adminOf(ROBLES) }, deps), { indexed: 1, pending: 0 });

    assert.deepEqual(embedder.calls, [{ texts: [`Mascotas\n\n${first}`, `Mascotas\n\n${second}`], kind: "document" }]);
    assert.deepEqual(repo.chunksOf(saved.value.id), [
      { content: first, embedding: FakeEmbedder.vectorOf(`Mascotas\n\n${first}`) },
      { content: second, embedding: FakeEmbedder.vectorOf(`Mascotas\n\n${second}`) },
    ]);
  });

  test("with nothing pending, the provider is not called", async () => {
    const { embedder, deps } = world();
    assert.deepEqual(await indexPendingArticles({ actor: adminOf(ROBLES) }, deps), { indexed: 0, pending: 0 });
    assert.deepEqual(embedder.calls, []);
  });

  test("an admin indexes only what they manage (R-04)", async () => {
    const { deps, article, statuses } = world();
    await publishArticle(article("Propio"), deps);
    await publishArticle(article("Ajeno", CEDROS), deps);
    assert.deepEqual(await indexPendingArticles({ actor: adminOf(ROBLES) }, deps), { indexed: 1, pending: 0 });
    assert.deepEqual(statuses(), ["Propio indexed", "Ajeno pending"]);
  });

  test("nobody else indexes anything, scopes or not", async () => {
    const { embedder, deps, article, statuses } = world();
    await publishArticle(article("Mascotas"), deps);
    for (const role of ["resident", "guard"] as const) {
      assert.deepEqual(await indexPendingArticles({ actor: { ...adminOf(ROBLES), role } }, deps), { indexed: 0, pending: 0 });
    }
    assert.deepEqual(embedder.calls, []);
    assert.deepEqual(statuses(), ["Mascotas pending"]);
  });

  test("after one failure of the provider, it stops and the rest stay pending (R-04)", async () => {
    const { embedder, deps, article, statuses } = world();
    for (const title of ["Uno", "Dos", "Tres"]) await publishArticle(article(title), deps);
    embedder.failAfter(1);
    assert.deepEqual(await indexPendingArticles({ actor: adminOf(ROBLES) }, deps), { indexed: 1, pending: 2 });
    assert.equal(embedder.calls.length, 2);
    assert.deepEqual(statuses(), ["Uno indexed", "Dos pending", "Tres pending"]);
  });
});

describe("publishAndIndex", () => {
  test("an article is indexed on its own when published (R-04)", async () => {
    const { deps, article, statuses } = world();
    assert.ok((await publishAndIndex(article("Mascotas"), deps)).ok);
    assert.deepEqual(statuses(), ["Mascotas indexed"]);
  });

  test("if the provider fails it is published anyway, and the next one brings it along (R-04)", async () => {
    const { embedder, deps, article, statuses } = world();
    embedder.failAfter(0);
    assert.ok((await publishAndIndex(article("Mascotas"), deps)).ok);
    assert.deepEqual(statuses(), ["Mascotas pending"]);
    embedder.recover();
    assert.ok((await publishAndIndex(article("Ruido"), deps)).ok);
    assert.deepEqual(statuses(), ["Mascotas indexed", "Ruido indexed"]);
  });

  test("if indexing breaks, the article is still published", async () => {
    const { repo, deps, article } = world();
    repo.findPending = async () => {
      throw new Error("connection lost");
    };
    const reported: unknown[] = [];
    const result = await publishAndIndex(article("Mascotas"), { ...deps, reportError: (error) => reported.push(error) });
    assert.ok(result.ok);
    assert.equal(String(reported), "Error: connection lost");
  });

  test("a rejected article is returned as such, and nothing is indexed", async () => {
    const { embedder, deps, article } = world();
    const result = await publishAndIndex(article(""), deps);
    assert.equal(result.ok ? "" : result.error.type, "EMPTY_TITLE");
    assert.deepEqual(embedder.calls, []);
  });
});
