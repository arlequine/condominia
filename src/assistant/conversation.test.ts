// What the screen shows of a conversation when it opens it (specs/asistente-reglamento.md, S-01, B-14, B-15).
import assert from "node:assert/strict";
import { AIMessageChunk } from "@langchain/core/messages";
import { tool } from "@langchain/core/tools";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { MemorySaver } from "@langchain/langgraph";
import { describe, test } from "vitest";
import { z } from "zod";
import { ok } from "../catalog/types.ts";
import type { RuleArticleId, RuleMatch } from "../rules/types.ts";
import { askAssistant, decideApprovals } from "./ask-assistant.ts";
import type { AskDeps } from "./ask-assistant.ts";
import { latestThread, startThread } from "./conversation.ts";
import { InMemoryThreads } from "./in-memory/in-memory-threads.ts";
import { looksFor, says, ScriptedModel } from "./scripted-model.ts";
import type { Reply } from "./scripted-model.ts";
import { searchRulesTool } from "./search-rules-tool.ts";
import { withdrawArticleTool } from "./withdraw-article-tool.ts";

const horario: RuleMatch = {
  articleId: "article-1" as RuleArticleId,
  title: "Alberca",
  rulebook: "Interno",
  subdivision: "Los Robles",
  text: "De 8 a 20",
  similarity: 0.9,
};
const source = { articleId: "article-1", title: "Alberca", rulebook: "Interno", subdivision: "Los Robles" };

/** Ana, with no conversations yet, and a model that says what it is told. */
function world(replies: Reply[]) {
  const model = new ScriptedModel(replies);
  const conversations = { threads: new InMemoryThreads({}, "ana"), checkpointer: new MemorySaver() };
  const ask = async (question: string, threadId: string) => {
    const deps = {
      ...conversations,
      model: async () => model,
      openToolbox: async () => ({ tools: [searchRulesTool(async () => ok([horario]))], site: "none" as const, close: async () => {} }),
    };
    for await (const event of askAssistant({ question, threadId }, deps)) void event;
  };
  return { model, conversations, ask };
}

describe("Asistente · conversaciones", () => {
  test("Escenario 17: retomar la conversación", async () => {
    const { model, conversations, ask } = world([looksFor("alberca"), says("De 8 a 20"), says("Igual"), says("Nueva")]);

    // Never used: an empty one.
    const first = await latestThread(conversations);
    assert.deepEqual(first.exchanges, []);

    await ask("¿Cuál es el horario de la alberca?", first.threadId);
    // As after reloading the screen.
    const resumed = await latestThread(conversations);
    assert.equal(resumed.threadId, first.threadId);
    assert.deepEqual(resumed.exchanges, [
      { question: "¿Cuál es el horario de la alberca?", status: "done", answer: "De 8 a 20", sources: [source], error: null, approvals: [] },
    ]);

    await ask("¿Y los fines de semana?", resumed.threadId);
    assert.deepEqual(
      model.calls[2]!.filter((message) => message.type === "human").map((message) => message.text),
      ["¿Cuál es el horario de la alberca?", "¿Y los fines de semana?"],
    );

    const fresh = await startThread(conversations);
    assert.notEqual(fresh.threadId, first.threadId);
    await ask("¿Hay gimnasio?", fresh.threadId);
    assert.deepEqual(
      model.calls[3]!.slice(1).map((message) => message.text),
      ["¿Hay gimnasio?"],
    );
    // The new one is now the latest.
    assert.equal((await latestThread(conversations)).threadId, fresh.threadId);
  });

  test("the screen shows every question, though the model receives only the last ones (B-17)", async () => {
    const { model, conversations, ask } = world([1, 2, 3, 4, 5, 6].map((n) => says(`R${n}`)));
    const { threadId } = await latestThread(conversations);
    for (const n of [1, 2, 3, 4, 5, 6]) await ask(`¿${n}?`, threadId);
    assert.equal(model.calls.at(-1)!.filter((message) => message.type === "human").length, 5);
    assert.deepEqual(
      (await latestThread(conversations)).exchanges.map(({ question, answer }) => `${question} ${answer}`),
      ["¿1? R1", "¿2? R2", "¿3? R3", "¿4? R4", "¿5? R5", "¿6? R6"],
    );
  });

  test("a question that did not end with an answer comes back as such (B-06)", async () => {
    const { conversations, ask } = world(Array.from({ length: 5 }, () => looksFor("alberca")));
    const { threadId } = await latestThread(conversations);
    await ask("¿Todo?", threadId);
    assert.deepEqual((await latestThread(conversations)).exchanges, [
      {
        question: "¿Todo?",
        status: "error",
        answer: "",
        sources: [],
        error: "No pude completar la respuesta. Prueba con una pregunta más concreta",
        approvals: [],
      },
    ]);
  });

  test("a question whose model failed before answering comes back as such (B-08)", async () => {
    const { conversations, ask } = world([new Error("overloaded")]);
    const { threadId } = await latestThread(conversations);
    await ask("¿Algo?", threadId);
    assert.deepEqual((await latestThread(conversations)).exchanges, [
      {
        question: "¿Algo?",
        status: "error",
        answer: "",
        sources: [],
        error: "El asistente no está disponible. Inténtalo de nuevo en unos minutos",
        approvals: [],
      },
    ]);
  });

  test("Escenario 20: cambio de rol", async () => {
    const readSitemap = { calls: 0 };
    const sitemap = tool(async () => (readSitemap.calls++, "<urlset/>"), { name: "read_sitemap", description: "El sitemap", schema: z.object({}) });
    // A new message each time: one reused would replace the first in the conversation, by its id.
    const asksSitemap = () => [
      new AIMessageChunk({ content: "", tool_call_chunks: [{ name: "read_sitemap", args: "{}", id: "s1", index: 0, type: "tool_call_chunk" }] }),
    ];
    const model = new ScriptedModel([asksSitemap(), says("Listo"), asksSitemap(), says("No puedo")]);
    const conversations = { threads: new InMemoryThreads({}, "ana"), checkpointer: new MemorySaver() };
    const { threadId } = await latestThread(conversations);
    // The tools of each question are those of the role it has then: the route builds them on every request.
    const asRole = (tools: StructuredToolInterface[]): AskDeps => ({
      ...conversations,
      model: async () => model,
      openToolbox: async () => ({ tools, site: "none" as const, close: async () => {} }),
    });
    const search = searchRulesTool(async () => ok([]));
    for await (const event of askAssistant({ question: "¿Y el sitio?", threadId }, asRole([search, sitemap]))) void event;
    assert.equal(readSitemap.calls, 1);

    for await (const event of askAssistant({ question: "¿Y ahora?", threadId }, asRole([search]))) void event;
    assert.equal(readSitemap.calls, 1);
    const refused = model.calls[3]!.at(-1)!;
    assert.equal(refused.type, "tool");
    assert.match(refused.text, /read_sitemap/);
  });

  test("Escenario 28: recargar con una aprobación pendiente", async () => {
    const asksWithdraw = [
      new AIMessageChunk({
        content: "",
        tool_call_chunks: [{ name: "withdraw_article", args: '{"articleId":"drones"}', id: "w", index: 0, type: "tool_call_chunk" }],
      }),
    ];
    const model = new ScriptedModel([asksWithdraw, says("Retirado")]);
    const withdrawn: string[] = [];
    const withdraw = withdrawArticleTool({
      describe: async (articleId) => ({ articleId, title: "Drones", rulebook: "Interno", subdivision: "Los Robles", version: 1 }),
      withdraw: async ({ articleId }) => (withdrawn.push(articleId), ok(undefined)),
    });
    const conversations = { threads: new InMemoryThreads({}, "admin"), checkpointer: new MemorySaver() };
    const deps: AskDeps = { ...conversations, model: async () => model, openToolbox: async () => ({ tools: [withdraw], site: "none", close: async () => {} }) };
    const { threadId } = await latestThread(conversations);
    for await (const event of askAssistant({ question: "Retira drones", threadId }, deps)) void event;

    // As after reloading the screen.
    const [exchange] = (await latestThread(conversations)).exchanges;
    assert.equal(exchange?.status, "approval");
    assert.deepEqual(
      exchange?.approvals.map(({ title, rulebook, subdivision }) => `${title} (${rulebook}, ${subdivision})`),
      ["Drones (Interno, Los Robles)"],
    );

    for await (const event of decideApprovals({ threadId, decisions: [{ id: exchange!.approvals[0]!.id, approve: true }] }, deps)) void event;
    assert.deepEqual(withdrawn, ["drones"]);
    assert.deepEqual(
      (await latestThread(conversations)).exchanges.map(({ status, answer }) => `${status} ${answer}`),
      ["done Retirado"],
    );
  });
});
