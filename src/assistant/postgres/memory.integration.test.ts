// What PostgresSaver keeps, and that its tables are ours (specs/asistente-reglamento.md B-14).
// It writes with its own connections, outside the transaction of the test: each test deletes its conversation.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { AIMessage, ToolMessage } from "@langchain/core/messages";
import { fakeModel } from "@langchain/core/testing";
import { afterAll, onTestFinished, test } from "vitest";
import { ok } from "../../catalog/types.ts";
import { localPool, serverPool } from "../../postgres/test-support.ts";
import type { RuleArticleId, RuleMatch } from "../../rules/types.ts";
import { createAgentLoop } from "../create-agent-loop.ts";
import { searchRulesTool } from "../search-rules-tool.ts";
import { conversationMemory, MEMORY_SCHEMA } from "./memory.ts";

const admin = localPool(1);
// As the app does.
const pool = serverPool(4);
afterAll(() => Promise.all([admin.end(), pool.end()]));

const alberca: RuleMatch = {
  articleId: "article-1" as RuleArticleId,
  title: "Alberca",
  rulebook: "Interno",
  subdivision: "Los Robles",
  text: "De 8:00 a 20:00",
  similarity: 0.9,
};

test("its tables come from the migration: setup() has nothing to do", async () => {
  const versions = async () => (await pool.query(`select array_agg(v order by v) as v from ${MEMORY_SCHEMA}.checkpoint_migrations`)).rows[0].v;
  const before = await versions();
  // With the owner of the tables: the server cannot create them.
  await conversationMemory(admin).setup();
  // If a new version of the package brings a migration, it shows up here: add it to a migration of ours.
  assert.deepEqual(await versions(), before);
  assert.deepEqual(before, [0, 1, 2, 3, 4, 5]);
});

test("a conversation comes back whole, with the articles its searches found (B-10, B-14)", async () => {
  const threadId = randomUUID();
  onTestFinished(() => conversationMemory(pool).deleteThread(threadId));
  const model = fakeModel()
    .respond(new AIMessage({ content: "", tool_calls: [{ name: "search_rules", args: { query: "alberca" }, id: "1", type: "tool_call" }] }))
    .respond(new AIMessage("De 8:00 a 20:00"));
  const tools = [searchRulesTool(async () => ok([alberca]))];
  assert.ok(
    (await createAgentLoop({ question: "¿Horario de la alberca?", threadId }, { model, tools, site: "none", checkpointer: conversationMemory(pool) })).ok,
  );

  // Another instance, as another request of the server would have.
  const saved = await conversationMemory(pool).getTuple({ configurable: { thread_id: threadId } });
  const messages = (saved?.checkpoint.channel_values["messages"] ?? []) as unknown[];
  assert.deepEqual(
    messages.map((message) => (message as { type: string }).type),
    ["human", "ai", "tool", "ai"],
  );
  const result = messages[2] as ToolMessage;
  assert.ok(ToolMessage.isInstance(result));
  assert.deepEqual(result.artifact, [alberca]);
});
