// What is sent to Voyage and how its answers are understood, without calling it (ADR-0017).
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { err, ok } from "../../catalog/types.ts";
import { VoyageEmbedder } from "./voyage-embedder.ts";

const vector = (first: number): number[] => [first, ...Array<number>(1023).fill(0)];
const answer = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const unavailable = err({ type: "UNAVAILABLE" });

function setUp(respond: (signal: AbortSignal) => Response | Promise<Response>, timeouts?: { document: number; query: number }) {
  const requests: { url: string; init: RequestInit }[] = [];
  const reported: string[] = [];
  const embedder = new VoyageEmbedder({
    apiKey: "secret-key",
    fetch: async (url, init = {}) => {
      requests.push({ url: String(url), init });
      return respond(init.signal!);
    },
    reportError: (message) => reported.push(message),
    ...(timeouts && { timeouts }),
  });
  return { embedder, requests, reported };
}

describe("VoyageEmbedder", () => {
  test.each(["document", "query"] as const)("asks for the embeddings of each %s, and sends nothing else (R-11)", async (kind) => {
    const { embedder, requests } = setUp(() => answer({ data: [{ index: 0, embedding: vector(1) }] }));
    assert.deepEqual(await embedder.embed(["¿Perros?"], kind), ok([vector(1)]));
    const [{ url, init } = assert.fail("no request")] = requests;
    assert.equal(url, "https://api.voyageai.com/v1/embeddings");
    assert.equal(init.method, "POST");
    assert.deepEqual(init.headers, { Authorization: "Bearer secret-key", "Content-Type": "application/json" });
    assert.deepEqual(JSON.parse(String(init.body)), { model: "voyage-4", input: ["¿Perros?"], input_type: kind, output_dimension: 1024 });
  });

  test("the embeddings come in the order of the texts, whatever the order of the answer", async () => {
    const { embedder } = setUp(() =>
      answer({
        data: [
          { index: 1, embedding: vector(0.2) },
          { index: 0, embedding: vector(0.1) },
        ],
      }),
    );
    assert.deepEqual(await embedder.embed(["a", "b"], "document"), ok([vector(0.1), vector(0.2)]));
  });

  test("an error of the provider is reported with its status, without the key or the texts", async () => {
    const { embedder, reported } = setUp(() => answer({ detail: "bad secret-key for ¿Perros?" }, 401));
    assert.deepEqual(await embedder.embed(["¿Perros?"], "query"), unavailable);
    assert.deepEqual(reported, ["Voyage: HTTP 401"]);
  });

  test("so is a network failure", async () => {
    const { embedder, reported } = setUp(() => {
      throw new TypeError("fetch failed for ¿Perros?");
    });
    assert.deepEqual(await embedder.embed(["¿Perros?"], "query"), unavailable);
    assert.deepEqual(reported, ["Voyage: TypeError"]);
  });

  test.each([
    ["it is not JSON", () => new Response("<html>")],
    ["it has another shape", () => answer({ embeddings: [] })],
    ["a vector has another size", () => answer({ data: [{ index: 0, embedding: [1, 2] }] })],
    ["a text is missing", () => answer({ data: [] })],
    [
      "a text is repeated",
      () =>
        answer({
          data: [
            { index: 0, embedding: vector(1) },
            { index: 0, embedding: vector(1) },
          ],
        }),
    ],
    ["it answers another text", () => answer({ data: [{ index: 1, embedding: vector(1) }] })],
  ])("an answer that cannot be trusted is a failure: %s", async (_, respond) => {
    const { embedder, reported } = setUp(respond);
    assert.deepEqual(await embedder.embed(["a"], "query"), unavailable);
    assert.equal(reported.length, 1);
  });

  test.each([
    ["query", { query: 10, document: 60_000 }],
    ["document", { query: 60_000, document: 10 }],
  ] as const)("a %s that takes too long is a failure (R-04, R-10)", async (kind, timeouts) => {
    const { embedder, reported } = setUp((signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))), timeouts);
    assert.deepEqual(await embedder.embed(["a"], kind), unavailable);
    assert.deepEqual(reported, ["Voyage: TimeoutError"]);
  });
});
