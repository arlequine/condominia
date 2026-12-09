// The assistant as the screen sees it: events, as they happen (specs/asistente-reglamento.md, B-01, B-08, B-09, B-12, B-14).
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test, vi } from "vitest";
import { ok } from "../catalog/types.ts";
import type { RuleArticleId, RuleMatch } from "../rules/types.ts";
import { askAssistant } from "./ask-assistant.ts";
import type { AssistantEvent } from "./types.ts";
import { looksFor, says, ScriptedModel } from "./scripted-model.ts";
import type { Reply } from "./scripted-model.ts";
import { searchRulesTool } from "./search-rules-tool.ts";

const QUESTION = "¿Puedo tener un perro?";
const ruido: RuleMatch = { articleId: "article-1" as RuleArticleId, title: "Ruido", rulebook: "Interno", subdivision: "Los Robles", text: "Hasta las 23:00", similarity: 0.9 };
const UNAVAILABLE = { type: "error", code: "ASSISTANT_UNAVAILABLE", message: "El asistente no está disponible. Inténtalo de nuevo en unos minutos" };

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => logged.mockRestore());

function world(replies: Reply[], { timeoutMs }: { timeoutMs?: number } = {}) {
  const model = new ScriptedModel(replies);
  const state = { opened: 0, closed: 0, modelsCreated: 0 };
  const deps = {
    model: async () => (state.modelsCreated++, model),
    openToolbox: async () => {
      state.opened++;
      return { tools: [searchRulesTool(async () => ok([ruido]))], site: "none" as const, close: async () => void state.closed++ };
    },
    ...(timeoutMs !== undefined && { timeoutMs }),
  };
  const ask = async (question = QUESTION) => {
    const events: AssistantEvent[] = [];
    for await (const event of askAssistant({ question }, deps)) events.push(event);
    return events;
  };
  return { model, state, ask };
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

  test("Escenario 11: el modelo falla", async () => {
    const broken = world([new Error("overloaded")]);
    assert.deepEqual(await broken.ask(), [UNAVAILABLE]);
    assert.deepEqual(broken.state, { opened: 1, closed: 1, modelsCreated: 1 });

    // After some text, the error comes last: the screen replaces what it showed (B-08).
    const cut = world([[...says("Según el"), new Error("connection reset")]]);
    assert.deepEqual(await cut.ask(), [{ type: "text", text: "Según el" }, UNAVAILABLE]);
    const events: AssistantEvent[] = [];
    for await (const event of askAssistant(
      { question: QUESTION },
      {
        model: async () => {
          throw new Error("Falta ASSISTANT_MODEL");
        },
        openToolbox: async () => ({ tools: [], site: "none", close: async () => {} }),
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

  test("Escenario 14: qué sale y qué se guarda", async () => {
    const { model, ask } = world([says("Uno"), says("Dos")]);
    await ask("¿Primera?");
    await ask("¿Segunda?");
    // The model receives the instructions and the question: nothing about who asks, nor earlier questions.
    assert.deepEqual(
      model.calls.map((messages) => messages.map((message) => message.type)),
      [["system", "human"], ["system", "human"]],
    );
    assert.equal(model.calls[1]![1]!.text, "¿Segunda?");
    assert.equal(model.calls[0]![0]!.text, model.calls[1]![0]!.text);
  });
});
