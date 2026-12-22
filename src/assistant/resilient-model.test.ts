// What happens when the model fails: one retry, and then the fallback (specs/asistente-reglamento.md, B-23 and B-24).
import assert from "node:assert/strict";
import { MemorySaver } from "@langchain/langgraph";
import { afterEach, beforeEach, describe, test, vi } from "vitest";
import { ok } from "../catalog/types.ts";
import { askAssistant } from "./ask-assistant.ts";
import { asked, showEvent } from "./chat.ts";
import { InMemoryThreads } from "./in-memory/in-memory-threads.ts";
import { looksFor, says, ScriptedModel } from "./scripted-model.ts";
import type { Reply } from "./scripted-model.ts";
import { searchRulesTool } from "./search-rules-tool.ts";
import { isTransient } from "./transient-failure.ts";
import type { AssistantEvent } from "./types.ts";

const THREAD = "00000000-0000-4000-8000-00000000000a";
const UNAVAILABLE = { type: "error", code: "ASSISTANT_UNAVAILABLE", message: "El asistente no está disponible. Inténtalo de nuevo en unos minutos" };
const failsWith = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => logged.mockRestore());

function world(replies: Reply[], { fallback, startTimeoutMs, timeoutMs }: { fallback?: Reply[]; startTimeoutMs?: number; timeoutMs?: number } = {}) {
  const model = new ScriptedModel(replies);
  const second = new ScriptedModel(fallback ?? []);
  const deps = {
    model: async () => model,
    ...(fallback && { fallback: async () => second }),
    ...(startTimeoutMs !== undefined && { startTimeoutMs }),
    ...(timeoutMs !== undefined && { timeoutMs }),
    openToolbox: async () => ({ tools: [searchRulesTool(async () => ok([]))], site: "none" as const, close: async () => {} }),
    threads: new InMemoryThreads({ [THREAD]: "ana" }, "ana"),
    checkpointer: new MemorySaver(),
  };
  const ask = async () => {
    const events: AssistantEvent[] = [];
    for await (const event of askAssistant({ question: "¿A qué hora abre la alberca?", threadId: THREAD }, deps)) events.push(event);
    return { events, shown: events.reduce(showEvent, asked("¿A qué hora abre la alberca?")) };
  };
  return { model, second, ask };
}

describe("Asistente · fallos del modelo", () => {
  test("Escenario 31: reintentar el modelo", async () => {
    const recovers = world([[...says("La alberca"), failsWith(503)], says("La alberca abre a las 7:00")]);
    const { events, shown } = await recovers.ask();
    assert.equal(recovers.model.calls.length, 2);
    assert.deepEqual(events, [
      { type: "text", text: "La alberca" },
      { type: "restart" },
      { type: "text", text: "La alberca abre a las 7:00" },
      { type: "done", sources: [] },
    ]);
    assert.equal(shown.answer, "La alberca abre a las 7:00");

    const broken = world([failsWith(503), failsWith(503)]);
    assert.deepEqual((await broken.ask()).events.at(-1), UNAVAILABLE);
    assert.equal(broken.model.calls.length, 2);

    // Repeating a call is the same turn (B-06).
    const eachTurn = world(Array.from({ length: 5 }, () => [failsWith(503), looksFor("alberca")]).flat());
    const last = (await eachTurn.ask()).events.at(-1);
    assert.equal(last?.type === "error" && last.code, "NO_ANSWER");
    assert.equal(eachTurn.model.calls.length, 10);
  });

  test("Escenario 34: modelo de respaldo", async () => {
    const cut = (): Reply => [...says("La alberca"), failsWith(503)];
    const { model, second, ask } = world([cut(), cut()], { fallback: [says("Abre a las 7:00")] });
    const { shown } = await ask();
    assert.equal(shown.status, "done");
    assert.equal(shown.answer, "Abre a las 7:00");
    assert.equal(model.calls.length, 2);
    // The same instructions and messages.
    assert.deepEqual(
      second.calls.map((messages) => messages.map((message) => [message.type, message.text])),
      [model.calls[0]!.map((message) => [message.type, message.text])],
    );
    assert.deepEqual(model.toolsReceived[0], ["search_rules"]);
    assert.deepEqual(second.toolsReceived, [["search_rules"]]);

    // The next turn starts again with the main one.
    const nextTurn = world([failsWith(503), failsWith(503), says("Abre a las 7:00")], { fallback: [looksFor("alberca")] });
    assert.equal((await nextTurn.ask()).shown.answer, "Abre a las 7:00");
    assert.equal(nextTurn.model.calls.length, 3);
    assert.equal(nextTurn.second.calls.length, 1);

    const hangs = world(["hang", "hang"], { fallback: [says("Abre a las 7:00")], startTimeoutMs: 20 });
    assert.equal((await hangs.ask()).shown.answer, "Abre a las 7:00");
    assert.equal(hangs.model.calls.length, 2);

    const bothFail = world([failsWith(503), failsWith(503)], { fallback: [failsWith(503)] });
    assert.deepEqual((await bothFail.ask()).events.at(-1), UNAVAILABLE);
    assert.equal(bothFail.second.calls.length, 1);
  });

  test("Escenario 35: fallos que no se repiten", async () => {
    for (const status of [400, 401, 403, 404]) {
      const { model, second, ask } = world([failsWith(status)], { fallback: [says("No debería")] });
      assert.deepEqual((await ask()).events, [UNAVAILABLE], String(status));
      assert.equal(model.calls.length, 1, String(status));
      assert.equal(second.calls.length, 0, String(status));
    }
  });

  test("a model that started has all the time of the question (B-08, B-23)", async () => {
    const slow: Reply = [...says("Abre "), 60, ...says("a las 7:00")];
    const { model, ask } = world([slow], { startTimeoutMs: 30 });
    assert.equal((await ask()).shown.answer, "Abre a las 7:00");
    assert.equal(model.calls.length, 1);
  });

  test("once the time of the question is over, nothing is repeated (B-08)", async () => {
    const { model, second, ask } = world(["hang"], { fallback: [says("Tarde")], timeoutMs: 20 });
    assert.deepEqual((await ask()).events, [UNAVAILABLE]);
    assert.equal(model.calls.length, 1);
    assert.equal(second.calls.length, 0);
  });

  test("whoever runs the application finds out, without what was asked (B-14)", async () => {
    const question = Object.assign(new Error("overloaded while answering ¿A qué hora abre la alberca?"), { status: 529 });
    await world([question, question], { fallback: [says("Abre a las 7:00")] }).ask();
    assert.deepEqual(logged.mock.calls, [
      ["El modelo falló y se repite la llamada: Error 529"],
      ["El modelo volvió a fallar y responde el de respaldo: Error 529"],
    ]);
  });
});

describe("transient failures", () => {
  const named = (name: string, fields = {}) => Object.assign(new Error("x"), { name, ...fields });
  test.each([
    ["too many requests", failsWith(429)],
    ["overloaded", failsWith(529)],
    ["Ollama", Object.assign(new Error("x"), { status_code: 500 })],
    ["fetch without a connection", new TypeError("fetch failed")],
    ["a connection that closes halfway", new TypeError("terminated")],
    ["a Worker without a connection", new Error("Network connection lost.")],
    ["the SDK of a provider without a connection", named("APIConnectionError")],
    ["a socket", named("Error", { code: "ECONNRESET" })],
    ["an error that arrives inside the stream", named("Error", { error: { type: "error", error: { type: "overloaded_error" } } })],
    ["another one wraps it", new Error("x", { cause: failsWith(503) })],
  ])("it may not happen again: %s", (_, error) => assert.equal(isTransient(error), true));

  test.each([
    ["a wrong key", failsWith(401)],
    ["a rejected request", failsWith(400)],
    ["an error of ours", new TypeError("x is not a function")],
    ["an error without details", new Error("overloaded")],
    // LangChain marks it: waiting does not bring the credit back.
    ["no credit left", Object.assign(failsWith(429), { [Symbol.for("langchain.errors.retryable")]: false })],
    ["a rejected request inside the stream", named("Error", { error: { type: "error", error: { type: "invalid_request_error" } } })],
    ["not an error", "503"],
    ["nothing", undefined],
  ])("it would happen again: %s", (_, error) => assert.equal(isTransient(error), false));
});
