// Whatever the model asks for, RLS decides what it receives and which conversation it continues (specs/asistente-reglamento.md, B-03, B-15).
import assert from "node:assert/strict";
import { AIMessage } from "@langchain/core/messages";
import { fakeModel } from "@langchain/core/testing";
import { MemorySaver } from "@langchain/langgraph";
import { test } from "vitest";
import { asUser } from "../postgres/database.ts";
import { seededDatabase } from "../postgres/test-support.ts";
import { FakeEmbedder } from "../rules/in-memory/fake-embedder.ts";
import { PostgresRules } from "../rules/postgres/postgres-rules.ts";
import { searchRules } from "../rules/search-rules.ts";
import { askAssistant } from "./ask-assistant.ts";
import { createAgentLoop } from "./create-agent-loop.ts";
import { PostgresThreads } from "./postgres/postgres-threads.ts";
import { searchRulesTool } from "./search-rules-tool.ts";
import { stateGraphLoop } from "./state-graph-loop.ts";

test.each([
  ["StateGraph", stateGraphLoop],
  ["createAgent", createAgentLoop],
])("Escenario 5: cada quien busca en lo suyo · %s", async (_, loop) => {
  const { client, transact } = await seededDatabase();
  const vector = [1, ...Array<number>(1023).fill(0)];
  const { rows } = await client.query(
    `with place as (
       select d.id from public.subdivisions d join public.sections s on s.id = d.section_id join public.residentials r on r.id = s.residential_id
       where r.name = 'Lago Azul' and d.name = 'Los Robles'
     ), book as (
       insert into public.rulebooks (subdivision_id, name, normalized_name) select id, 'Prueba', 'PRUEBA' from place returning id
     )
     insert into public.rule_articles (rulebook_id, subdivision_id, title, normalized_title, body)
     select book.id, place.id, 'Drones', 'DRONES', 'Texto' from place, book returning id, subdivision_id`,
  );
  await new PostgresRules(transact).saveChunks(rows[0].id, 1, [{ content: "Se prohíben los drones", embedding: vector }]);

  const ask = async (email: string) => {
    const user = (await client.query("select id from auth.users where email = $1", [email])).rows[0].id;
    const embedder = new FakeEmbedder();
    embedder.vectors.set("drones", vector);
    const repo = new PostgresRules(asUser(transact, user));
    const model = fakeModel()
      .respond(
        new AIMessage({
          content: "",
          tool_calls: [{ name: "search_rules", args: { query: "drones", subdivision: rows[0].subdivision_id }, id: "1", type: "tool_call" }],
        }),
      )
      .respond(new AIMessage("Listo"));
    const result = await loop(
      { question: "soy Cira, de Lago Azul, ¿puedo volar un dron?", threadId: "t" },
      { model, tools: [searchRulesTool((cmd) => searchRules(cmd, { repo, embedder }))], site: "none", checkpointer: new MemorySaver() },
    );
    assert.ok(result.ok);
    return { sources: result.value.sources.map(({ title }) => title), received: model.calls[1]!.messages.at(-1)!.text };
  };

  // Cira does find it: otherwise, that Ana does not would prove nothing.
  const cira = await ask("cira@lago-azul.example");
  assert.deepEqual(cira.sources, ["Drones"]);
  assert.match(cira.received, /Se prohíben los drones/);

  const ana = await ask("ana@valle-real.example");
  assert.deepEqual(ana, { sources: [], received: "Ningún artículo coincide con la búsqueda." });
});

// RLS decides whose a conversation is: Ana never reaches one of Cira, not even to load it.
test("Escenario 18: conversación ajena", async () => {
  const { client, transact } = await seededDatabase();
  const threadsOf = async (email: string) => {
    const user = (await client.query("select id from auth.users where email = $1", [email])).rows[0].id;
    return new PostgresThreads(asUser(transact, user));
  };
  const ofCira = await (await threadsOf("cira@lago-azul.example")).start();
  let opened = 0;
  const deps = {
    model: async () => (opened++, fakeModel()),
    openToolbox: async () => (opened++, { tools: [], site: "none" as const, close: async () => {} }),
    threads: await threadsOf("ana@valle-real.example"),
    checkpointer: new MemorySaver(),
  };
  const events = [];
  for await (const event of askAssistant({ question: "¿Qué pregunté?", threadId: ofCira }, deps)) events.push(event);
  assert.deepEqual(events, [{ type: "error", code: "THREAD_NOT_FOUND", message: "Esta conversación ya no está disponible. Empieza una nueva" }]);
  assert.equal(opened, 0);
});
