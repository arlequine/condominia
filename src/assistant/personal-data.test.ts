// What of a question never reaches the provider of the model (specs/asistente-reglamento.md, B-25).
import assert from "node:assert/strict";
import { MemorySaver } from "@langchain/langgraph";
import { describe, test } from "vitest";
import { ok } from "../catalog/types.ts";
import type { RuleArticleId, RuleMatch } from "../rules/types.ts";
import { askAssistant } from "./ask-assistant.ts";
import { latestThread } from "./conversation.ts";
import { InMemoryThreads } from "./in-memory/in-memory-threads.ts";
import { hidePersonalData } from "./personal-data.ts";
import { looksFor, says, ScriptedModel } from "./scripted-model.ts";
import { searchRulesTool } from "./search-rules-tool.ts";

const THREAD = "00000000-0000-4000-8000-00000000000a";
const QUESTION = "¿Puedo hacer ruido? Soy ana@correo.mx, 55 1234 5678, tarjeta 4111 1111 1111 1111";
const HIDDEN = "¿Puedo hacer ruido? Soy [correo], [teléfono], tarjeta [tarjeta]";

test("Escenario 36: datos personales", async () => {
  const model = new ScriptedModel([looksFor("ruido"), says("Hasta las 23:00"), says("Sí")]);
  const office: RuleMatch = {
    articleId: "article-1" as RuleArticleId,
    title: "Administración",
    rulebook: "Interno",
    subdivision: "Los Robles",
    text: "Llama al 55 8765 4321",
    similarity: 0.9,
  };
  const conversations = { threads: new InMemoryThreads({ [THREAD]: "ana" }, "ana"), checkpointer: new MemorySaver() };
  const ask = async (question: string) => {
    const deps = {
      ...conversations,
      model: async () => model,
      openToolbox: async () => ({ tools: [searchRulesTool(async () => ok([office]))], site: "none" as const, close: async () => {} }),
    };
    for await (const event of askAssistant({ question, threadId: THREAD }, deps)) assert.notEqual(event.type, "error");
  };
  const received = (call: number, type: string) => model.calls[call]!.filter((message) => message.type === type).map((message) => message.text);

  await ask(QUESTION);
  assert.deepEqual(received(0, "human"), [HIDDEN]);
  assert.match(received(1, "tool")[0]!, /55 8765 4321/);
  const next = "¿el depósito es de $2,000 y cierran a las 23:00?";
  await ask(next);
  assert.deepEqual(received(2, "human"), [HIDDEN, next]);
  // What is kept, and shown, is what they wrote.
  assert.deepEqual(
    (await latestThread(conversations)).exchanges.map(({ question }) => question),
    [QUESTION, next],
  );
});

describe("hidePersonalData", () => {
  test.each([
    ["ANA.Lopez+casa@sub.correo.com.mx", "[correo]"],
    ["escribe a josé@peña.mx.", "escribe a [correo]."],
    ["5512345678", "[teléfono]"],
    ["(55) 1234-5678", "[teléfono]"],
    ["55.12.34.56.78", "[teléfono]"],
    ["+52 55 1234 5678", "[teléfono]"],
    ["+52 1 55 1234 5678", "[teléfono]"],
    ["525512345678", "[teléfono]"],
    ["marca 55 1234 5678 o 81 8765 4321", "marca [teléfono] o [teléfono]"],
    ["4111-1111-1111-1111", "[tarjeta]"],
    ["378282246310005", "[tarjeta]"], // 15 digits
    ["4111 1111 1111 1111 12/28", "[tarjeta] 12/28"],
    ["casa 12 4111 1111 1111 1111", "casa 12 [tarjeta]"],
    ["4111111111111111 5500005555555559", "[tarjeta] [tarjeta]"],
  ])("%s", (text, expected) => assert.equal(hidePersonalData(text), expected));

  test.each([
    "¿el depósito es de $2,000 y cierran a las 23:00?",
    "del 2026-12-21 10:30 al 2026-12-22 11:30",
    "vivo en la casa 12, manzana 4",
    "el folio 1234 5678 9012 3456", // as long as a card, but not valid
    "123456789",
    "arroba @ana y a@b",
    "",
  ])("nothing to hide: %s", (text) => assert.equal(hidePersonalData(text), text));
});
