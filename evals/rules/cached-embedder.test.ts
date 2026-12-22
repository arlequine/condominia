import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onTestFinished, test } from "vitest";
import { err, ok } from "../../src/catalog/types.ts";
import type { Embedder, EmbeddingKind } from "../../src/rules/ports.ts";
import { cachedEmbedder } from "./cached-embedder.ts";

function setUp() {
  const folder = mkdtempSync(join(tmpdir(), "vectors-"));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  const file = join(folder, "cache", "vectors.json");
  const calls: { texts: string[]; kind: EmbeddingKind }[] = [];
  const waits: number[] = [];
  let now = 0;
  const provider: Embedder & { fails: boolean } = {
    fails: false,
    async embed(texts, kind) {
      calls.push({ texts, kind });
      return provider.fails ? err({ type: "UNAVAILABLE" }) : ok(texts.map((text) => [text.length, kind === "query" ? 1 : 0]));
    },
  };
  const open = () => cachedEmbedder(provider, { file, pauseMs: 100, now: () => now, wait: async (ms) => (waits.push(ms), void (now += ms)) });
  return { file, calls, waits, provider, open, passes: (ms: number) => void (now += ms) };
}

test("a text is only asked for once, also by the next run", async () => {
  const { calls, open } = setUp();
  assert.deepEqual(
    await open().embed(["perro", "gato"], "query"),
    ok([
      [5, 1],
      [4, 1],
    ]),
  );
  assert.deepEqual(
    await open().embed(["gato", "alberca", "perro"], "query"),
    ok([
      [4, 1],
      [7, 1],
      [5, 1],
    ]),
  );
  await open().embed(["perro"], "query");
  assert.deepEqual(
    calls.map(({ texts }) => texts),
    [["perro", "gato"], ["alberca"]],
  );
});

test("the same text is another vector as a document and as a question", async () => {
  const { calls, open } = setUp();
  const embedder = open();
  await embedder.embed(["perro"], "query");
  assert.deepEqual(await embedder.embed(["perro"], "document"), ok([[5, 0]]));
  assert.equal(calls.length, 2);
});

test("calls are spaced out, and what is kept does not wait", async () => {
  const { waits, open, passes } = setUp();
  const embedder = open();
  await embedder.embed(["a"], "query");
  passes(30);
  await embedder.embed(["a"], "query");
  await embedder.embed(["b"], "query");
  assert.deepEqual(waits, [70]);
  passes(500);
  await embedder.embed(["c"], "query");
  assert.deepEqual(waits, [70]);
});

test("by default it waits for real", async () => {
  const { file, provider } = setUp();
  const embedder = cachedEmbedder(provider, { file, pauseMs: 40 });
  await embedder.embed(["a"], "query");
  const started = performance.now();
  await embedder.embed(["b"], "query");
  assert.ok(performance.now() - started >= 30);
});

test("a failure is not kept", async () => {
  const { calls, provider, open } = setUp();
  provider.fails = true;
  assert.deepEqual(await open().embed(["a"], "query"), err({ type: "UNAVAILABLE" }));
  provider.fails = false;
  assert.equal((await open().embed(["a"], "query")).ok, true);
  assert.equal(calls.length, 2);
});

test("the file does not say what the texts were, and a broken one stops the run", async () => {
  const { file, open } = setUp();
  await open().embed(["perro"], "query");
  assert.doesNotMatch(readFileSync(file, "utf8"), /perro/);
  writeFileSync(file, "{");
  assert.throws(open, SyntaxError);
});
