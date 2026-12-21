// Withdrawing an article with its approval, against the seed and with the real checkpointer
// (specs/asistente-reglamento.md, B-18 to B-20). Each test deletes its conversation: PostgresSaver writes outside
// the transaction of the test.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { AIMessageChunk } from "@langchain/core/messages";
import { afterAll, onTestFinished, test } from "vitest";
import { accessOf } from "../../access/access.ts";
import { findProfile } from "../../access/postgres/postgres-access.ts";
import type { UserId } from "../../catalog/types.ts";
import { asUser } from "../../postgres/database.ts";
import { localPool, seededDatabase } from "../../postgres/test-support.ts";
import { askAssistant, decideApprovals } from "../ask-assistant.ts";
import type { AskDeps } from "../ask-assistant.ts";
import { InMemoryThreads } from "../in-memory/in-memory-threads.ts";
import { says, ScriptedModel } from "../scripted-model.ts";
import type { Reply } from "../scripted-model.ts";
import type { AssistantEvent } from "../types.ts";
import { withdrawArticleTool } from "../withdraw-article-tool.ts";
import { conversationMemory } from "./memory.ts";
import { postgresWithdraw } from "./postgres-withdraw.ts";

const pool = localPool(4);
afterAll(() => pool.end());

const withdraws = (articleId: string): AIMessageChunk[] => [
  new AIMessageChunk({
    content: "",
    tool_call_chunks: [{ name: "withdraw_article", args: JSON.stringify({ articleId }), id: "w", index: 0, type: "tool_call_chunk" }],
  }),
];

/** The administration of Valle Real, with the seed, asking in a new conversation. */
async function asValleReal() {
  const { client, transact } = await seededDatabase();
  const admin = (await client.query<{ id: UserId }>("select id from auth.users where email = 'admin@valle-real.example'")).rows[0]!.id;
  const access = accessOf(admin, await findProfile(asUser(transact, admin)));
  assert.equal(access.kind, "granted");
  const actor = access.kind === "granted" ? access.actor : null;
  const articleOf = async (residential: string, title: string) =>
    (
      await client.query<{ id: string }>(
        `select a.id from public.rule_articles a join public.rulebooks b on b.id = a.rulebook_id join public.subdivisions d on d.id = a.subdivision_id
         join public.sections s on s.id = d.section_id join public.residentials r on r.id = s.residential_id
         where r.name = $1 and d.name = 'Los Robles' and b.name = 'Interno' and a.title = $2`,
        [residential, title],
      )
    ).rows[0]!.id;
  const threadId = randomUUID();
  onTestFinished(() => conversationMemory(pool).deleteThread(threadId));
  const collect = async (events: AsyncIterable<AssistantEvent>) => {
    const all: AssistantEvent[] = [];
    for await (const event of events) all.push(event);
    return all;
  };
  /** A model that says what it is told, once the ids of the articles are known. */
  const asks = (replies: Reply[]) => {
    const model = new ScriptedModel(replies);
    const deps: AskDeps = {
      model: async () => model,
      openToolbox: async () => ({ tools: [withdrawArticleTool(postgresWithdraw(actor!, asUser(transact, admin)))], site: "none", close: async () => {} }),
      // The owner is checked in postgres-threads.integration.test.ts.
      threads: new InMemoryThreads({ [threadId]: "admin" }, "admin"),
      checkpointer: conversationMemory(pool),
    };
    return {
      model,
      question: (question: string) => collect(askAssistant({ question, threadId }, deps)),
      decide: (decisions: { id: string; approve: boolean }[]) => collect(decideApprovals({ threadId, decisions }, deps)),
    };
  };
  return { client, admin, articleOf, asks };
}

const approvalIn = (events: AssistantEvent[]) => {
  const last = events.at(-1);
  assert.equal(last?.type, "approval", JSON.stringify(events));
  return last.type === "approval" ? last.approvals : [];
};

test("Escenario 22: aprobar un retiro · Postgres", async () => {
  const { client, admin, articleOf, asks } = await asValleReal();
  const mudanzas = await articleOf("Valle Real", "Mudanzas");
  const { question, decide } = asks([withdraws(mudanzas), says("Listo")]);
  const [approval] = approvalIn(await question("Retira el artículo de mudanzas"));
  assert.deepEqual({ ...approval, id: undefined }, { id: undefined, articleId: mudanzas, title: "Mudanzas", rulebook: "Interno", subdivision: "Los Robles" });
  assert.equal((await client.query("select status from public.rule_articles where id = $1", [mudanzas])).rows[0].status, "pending");

  assert.deepEqual((await decide([{ id: approval!.id, approve: true }])).at(-1), { type: "done", sources: [] });
  assert.equal((await client.query("select status from public.rule_articles where id = $1", [mudanzas])).rows[0].status, "withdrawn");
  const { rows } = await client.query("select actor_id from public.audit_entries where action = 'RULE_ARTICLE_WITHDRAWN' and details->>'title' = 'Mudanzas'");
  assert.deepEqual(rows, [{ actor_id: admin }]);
});

test("Escenario 25: algo cambió antes de aprobar · Postgres", async () => {
  const { client, articleOf, asks } = await asValleReal();
  const ruido = await articleOf("Valle Real", "Ruido");
  const { question, decide } = asks([withdraws(ruido)]);
  const [approval] = approvalIn(await question("Retira el artículo de ruido"));
  await client.query("update public.rule_articles set version = version + 1, body = 'Otro texto' where id = $1", [ruido]);
  assert.deepEqual((await decide([{ id: approval!.id, approve: true }])).at(-1), {
    type: "error",
    code: "VERSION_CONFLICT",
    message: "El artículo cambió mientras lo editabas. Revísalo e inténtalo de nuevo",
  });
  assert.equal((await client.query("select status from public.rule_articles where id = $1", [ruido])).rows[0].status, "pending");
  // Saved as the result of its call: nothing is left pending (B-20).
  assert.equal((await decide([{ id: approval!.id, approve: true }])).at(-1)?.type, "error");
  assert.equal((await client.query("select status from public.rule_articles where id = $1", [ruido])).rows[0].status, "pending");
});

test("Escenario 26: lo que se muestra sale de la base · Postgres", async () => {
  const { articleOf, asks } = await asValleReal();
  const ofLagoAzul = await articleOf("Lago Azul", "Ruido");
  const { model, question } = asks([withdraws(ofLagoAzul), says("No existe")]);
  assert.equal((await question("Retira el artículo de ruido de Lago Azul")).at(-1)?.type, "done");
  assert.equal(model.calls.at(-1)!.at(-1)!.text, "El artículo no existe");
});
