// Where conversations are kept (specs/asistente-reglamento.md B-14). Its tables are created by the migration
// *_assistant_threads.sql, not by setup(): see its test.
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import type { Pool } from "pg";

export const MEMORY_SCHEMA = "assistant_memory";

/** It reads and writes with the connection itself, never as a user: open a conversation only after its owner was checked (B-15). */
export function conversationMemory(pool: Pool): PostgresSaver {
  return new PostgresSaver(pool, undefined, { schema: MEMORY_SCHEMA });
}
