// The application never sends a question to who keeps traces (specs/asistente-reglamento.md, B-28).
import assert from "node:assert/strict";
import { MemorySaver } from "@langchain/langgraph";
import { test, vi } from "vitest";
import { ok } from "../catalog/types.ts";
import { askAssistant } from "./ask-assistant.ts";
import { InMemoryThreads } from "./in-memory/in-memory-threads.ts";
import { looksFor, says, ScriptedModel } from "./scripted-model.ts";
import { searchRulesTool } from "./search-rules-tool.ts";

const THREAD = "00000000-0000-4000-8000-00000000000a";

test("Escenario 41: sin trazas en la aplicación", async () => {
  for (const name of ["LANGSMITH_TRACING_V2", "LANGCHAIN_TRACING_V2", "LANGSMITH_TRACING", "LANGCHAIN_TRACING"]) vi.stubEnv(name, "true");
  vi.stubEnv("LANGSMITH_API_KEY", "not-a-real-key");
  vi.stubEnv("LANGSMITH_ENDPOINT", "https://traces.invalid");
  const sent: string[] = [];
  vi.stubGlobal("fetch", async (url: unknown) => (sent.push(String(url)), new Response("{}")));
  try {
    let last = "";
    for await (const event of askAssistant(
      { question: "¿Puedo tener un perro?", threadId: THREAD },
      {
        model: async () => new ScriptedModel([looksFor("perros"), says("Sí")]),
        openToolbox: async () => ({ tools: [searchRulesTool(async () => ok([]))], site: "none", close: async () => {} }),
        threads: new InMemoryThreads({ [THREAD]: "ana" }, "ana"),
        checkpointer: new MemorySaver(),
      },
    ))
      last = event.type;
    assert.equal(last, "done");
    // Traces leave in batches, a moment later.
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.deepEqual(sent, []);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
