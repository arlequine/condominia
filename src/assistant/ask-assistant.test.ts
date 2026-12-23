// The assistant as the screen sees it: events, as they happen (specs/asistente-reglamento.md, B-01, B-08, B-09, B-12, B-14, B-15, B-22).
import assert from "node:assert/strict";
import { MemorySaver } from "@langchain/langgraph";
import { afterEach, beforeEach, describe, test, vi } from "vitest";
import { ok } from "../catalog/types.ts";
import type { RuleArticleId, RuleMatch } from "../rules/types.ts";
import { askAssistant } from "./ask-assistant.ts";
import { InMemoryThreads } from "./in-memory/in-memory-threads.ts";
import type { AssistantEvent } from "./types.ts";
import { looksFor, says, ScriptedModel } from "./scripted-model.ts";
import type { Reply } from "./scripted-model.ts";
import { searchRulesTool } from "./search-rules-tool.ts";

const QUESTION = "¿Puedo tener un perro?";
const [ANA, OTHER_OF_ANA, CIRA] = ["00000000-0000-4000-8000-00000000000a", "00000000-0000-4000-8000-00000000000b", "00000000-0000-4000-8000-00000000000c"];
const THREAD_NOT_FOUND = { type: "error", code: "THREAD_NOT_FOUND", message: "Esta conversación ya no está disponible. Empieza una nueva" };
const ruido: RuleMatch = {
  articleId: "article-1" as RuleArticleId,
  title: "Ruido",
  rulebook: "Interno",
  subdivision: "Los Robles",
  text: "Hasta las 23:00",
  similarity: 0.9,
};
const UNAVAILABLE = { type: "error", code: "ASSISTANT_UNAVAILABLE", message: "El asistente no está disponible. Inténtalo de nuevo en unos minutos" };

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => logged.mockRestore());

function world(replies: Reply[], { timeoutMs }: { timeoutMs?: number } = {}) {
  const model = new ScriptedModel(replies);
  // Two conversations of Ana, who asks, and one of Cira.
  const threads = new InMemoryThreads({ [ANA]: "ana", [OTHER_OF_ANA]: "ana", [CIRA]: "cira" }, "ana");
  const state = { opened: 0, closed: 0, modelsCreated: 0 };
  const deps = {
    model: async (): Promise<ScriptedModel> => (state.modelsCreated++, model),
    openToolbox: async () => {
      state.opened++;
      return { tools: [searchRulesTool(async () => ok([ruido]))], site: "none" as const, close: async () => void state.closed++ };
    },
    threads,
    checkpointer: new MemorySaver(),
    ...(timeoutMs !== undefined && { timeoutMs }),
  };
  const ask = async (question = QUESTION, threadId = ANA) => {
    const events: AssistantEvent[] = [];
    for await (const event of askAssistant({ question, threadId }, deps)) events.push(event);
    return events;
  };
  return { model, state, threads, deps, ask };
}

describe("Asistente · eventos", () => {
  test("Escenario 3: pregunta no válida", async () => {
    const { state, ask } = world([]);
    assert.deepEqual(await ask("  \n "), [{ type: "error", code: "EMPTY_QUESTION", message: "Escribe tu pregunta" }]);
    assert.deepEqual(await ask("a".repeat(501)), [{ type: "error", code: "QUESTION_TOO_LONG", message: "La pregunta admite como máximo 500 caracteres" }]);
    assert.deepEqual(state, { opened: 0, closed: 0, modelsCreated: 0 });
  });

  test("the limit counts characters, not UTF-16 units (HU-12 R-09)", async () => {
    const { ask } = world([says("Sí")]);
    assert.equal((await ask("😀".repeat(500))).at(-1)?.type, "done");
  });

  test("a failure of the provider is logged without what was asked, which its message may repeat (B-14)", async () => {
    const failure = Object.assign(new Error(`400 Invalid request: contents[0].text="${QUESTION}"`), { name: "BadRequestError", status: 400 });
    const { ask } = world([failure]);
    assert.deepEqual(await ask(), [UNAVAILABLE]);
    assert.deepEqual(logged.mock.calls, [["El asistente falló:", "BadRequestError 400"]]);
  });

  test("what fails before the question is sent keeps its message: it says what to configure", async () => {
    const { ask, deps } = world([]);
    deps.model = async () => Promise.reject(new Error("ASSISTANT_MODEL debe tener la forma proveedor:modelo"));
    assert.deepEqual(await ask(), [UNAVAILABLE]);
    assert.deepEqual(logged.mock.calls, [["El asistente falló:", "Error: ASSISTANT_MODEL debe tener la forma proveedor:modelo"]]);

    logged.mockClear();
    const withFallback = world([Object.assign(new Error("x"), { status: 503 }), Object.assign(new Error("x"), { status: 503 })]);
    Object.assign(withFallback.deps, { fallback: async () => Promise.reject(new Error("ASSISTANT_FALLBACK_MODEL nombra un proveedor desconocido: x")) });
    assert.deepEqual((await withFallback.ask()).at(-1), UNAVAILABLE);
    assert.ok(logged.mock.calls.some((call: unknown[]) => call[1] === "Error: ASSISTANT_FALLBACK_MODEL nombra un proveedor desconocido: x"));
  });

  test("Escenario 11: el modelo falla", async () => {
    const broken = world([new Error("overloaded")]);
    assert.deepEqual(await broken.ask(), [UNAVAILABLE]);
    assert.deepEqual(broken.state, { opened: 1, closed: 1, modelsCreated: 1 });

    // After some text, the error comes last: the screen replaces what it showed (B-08).
    const cut = world([[...says("Según el"), new Error("connection reset")]]);
    assert.deepEqual(await cut.ask(), [{ type: "text", text: "Según el" }, UNAVAILABLE]);
    const events: AssistantEvent[] = [];
    for await (const event of askAssistant(
      { question: QUESTION, threadId: ANA },
      {
        model: async () => {
          throw new Error("Falta ASSISTANT_MODEL");
        },
        openToolbox: async () => ({ tools: [], site: "none", close: async () => {} }),
        threads: new InMemoryThreads({ [ANA]: "ana" }, "ana"),
        checkpointer: new MemorySaver(),
      },
    ))
      events.push(event);
    assert.deepEqual(events, [UNAVAILABLE]);

    const slow = world(["hang"], { timeoutMs: 20 });
    assert.deepEqual(await slow.ask(), [UNAVAILABLE]);
    assert.deepEqual(slow.state, { opened: 1, closed: 1, modelsCreated: 1 });

    // Whoever runs the application finds out why, but never what was asked (B-14).
    assert.equal(logged.mock.calls.length, 4);
    for (const call of logged.mock.calls) assert.doesNotMatch(call.join(" "), /perro/);
  });

  test("Escenario 12: streaming", async () => {
    const { ask } = world([looksFor("ruido", "Voy a revisar"), says("Hasta ", "las 23:00")]);
    assert.deepEqual(await ask(), [
      { type: "text", text: "Voy a revisar" },
      { type: "tool" },
      { type: "text", text: "Hasta " },
      { type: "text", text: "las 23:00" },
      { type: "done", sources: [{ articleId: "article-1", title: "Ruido", rulebook: "Interno", subdivision: "Los Robles" }] },
    ]);
  });

  test("the errors of the loop reach the screen", async () => {
    const { ask } = world(Array.from({ length: 5 }, () => looksFor("ruido")));
    const events = await ask();
    assert.deepEqual(events.at(-1), { type: "error", code: "NO_ANSWER", message: "No pude completar la respuesta. Prueba con una pregunta más concreta" });
    assert.equal(events.filter(({ type }) => type === "tool").length, 5);
  });

  // The 90 days: database/tests/assistant.test.sql.
  test("Escenario 14: qué sale y qué se guarda", async () => {
    const { model, ask } = world([says("Uno"), says("Dos"), says("Tres")]);
    await ask("¿Primera?");
    await ask("¿Segunda?");
    await ask("¿Tercera?", OTHER_OF_ANA);
    // The instructions, and the questions and answers of its own conversation: nothing about who asks.
    assert.deepEqual(
      model.calls.map((messages) => messages.map((message) => message.type)),
      [
        ["system", "human"],
        ["system", "human", "ai", "human"],
        ["system", "human"],
      ],
    );
    assert.deepEqual(
      model.calls[1]!.slice(1).map((message) => message.text),
      ["¿Primera?", "Uno", "¿Segunda?"],
    );
    assert.equal(model.calls[2]![1]!.text, "¿Tercera?");
    assert.equal(model.calls[0]![0]!.text, model.calls[2]![0]!.text);
    for (const [logged_] of logged.mock.calls) assert.doesNotMatch(String(logged_), /Primera|Segunda|Tercera|Uno|Dos|Tres/);
  });

  test("Escenario 18: conversación ajena", async () => {
    for (const threadId of [CIRA, "00000000-0000-4000-8000-0000000000ff", "no-es-un-id"]) {
      const { state, model, ask } = world([says("De Cira")]);
      assert.deepEqual(await ask(QUESTION, threadId), [THREAD_NOT_FOUND], threadId);
      assert.deepEqual(state, { opened: 0, closed: 0, modelsCreated: 0 }, threadId);
      assert.equal(model.calls.length, 0, threadId);
    }
  });

  test("Escenario 29: límite de preguntas", async () => {
    const LIMIT = { type: "error", code: "QUESTION_LIMIT", message: "Llegaste al límite de 20 preguntas en 24 horas. Inténtalo de nuevo más tarde" };
    // The first one ends in an error, and counts.
    const { model, state, threads, ask } = world([new Error("overloaded"), ...Array.from({ length: 20 }, () => says("Sí"))]);
    for (let i = 1; i <= 19; i++) await ask(QUESTION, i % 2 === 0 ? ANA : OTHER_OF_ANA);
    assert.equal((await ask()).at(-1)?.type, "done");
    const before = { asked: threads.lastAsked(ANA), opened: state.opened };
    // One that is not valid never counted, and says why before the limit does.
    assert.deepEqual(await ask(" "), [{ type: "error", code: "EMPTY_QUESTION", message: "Escribe tu pregunta" }]);
    assert.deepEqual(await ask(), [LIMIT]);
    assert.equal(model.calls.length, 20);
    assert.deepEqual({ asked: threads.lastAsked(ANA), opened: state.opened }, before);
    threads.minutesPass(24 * 60);
    assert.equal((await ask()).at(-1)?.type, "done");
  });

  test("a question is checked before its conversation, and recorded in it (B-01, B-15)", async () => {
    const { threads, ask } = world([says("Sí")]);
    assert.deepEqual(await ask("  ", CIRA), [{ type: "error", code: "EMPTY_QUESTION", message: "Escribe tu pregunta" }]);
    const before = threads.lastAsked(ANA);
    await ask();
    assert.ok(threads.lastAsked(ANA) > before);
    assert.equal(threads.lastAsked(OTHER_OF_ANA), 0);
  });
});
