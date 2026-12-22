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

  test("Asistente, escenario 32: reintentar la búsqueda", async () => {
    const good = () => answer({ data: [{ index: 0, embedding: vector(1) }] });
    const offline = (): Response => {
      throw new TypeError("fetch failed");
    };
    for (const first of [() => answer({}, 503), () => answer({}, 429), offline]) {
      const replies = [first, good];
      const { embedder, requests, reported } = setUp(() => replies.shift()!());
      assert.deepEqual(await embedder.embed(["a"], "query"), ok([vector(1)]));
      assert.equal(requests.length, 2);
      assert.deepEqual(reported, []);
    }
    for (const always of [() => answer({}, 503), offline]) {
      const { embedder, requests, reported } = setUp(always);
      assert.deepEqual(await embedder.embed(["a"], "query"), unavailable);
      assert.equal(requests.length, 2);
      assert.equal(reported.length, 1);
    }
    // Both attempts share the time of one: the second is cancelled when the first would have been.
    const signals: AbortSignal[] = [];
    const slow = setUp(
      (signal) => {
        signals.push(signal);
        if (signals.length === 1) return answer({}, 503);
        return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
      },
      { query: 20, document: 60_000 },
    );
    assert.deepEqual(await slow.embedder.embed(["a"], "query"), unavailable);
    assert.equal(signals[0], signals[1]);
    // Out of time, there is no other attempt.
    const hangs = setUp((signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))), { query: 20, document: 60_000 });
    assert.deepEqual(await hangs.embedder.embed(["a"], "query"), unavailable);
    assert.equal(hangs.requests.length, 1);
  });

  test("only a search repeats a call, and not one the provider rejects (B-23)", async () => {
    for (const [kind, status] of [
      ["document", 503],
      ["query", 401],
      ["query", 400],
    ] as const) {
      const { embedder, requests } = setUp(() => answer({}, status));
      assert.deepEqual(await embedder.embed(["a"], kind), unavailable);
      assert.equal(requests.length, 1, `${kind} ${status}`);
    }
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
