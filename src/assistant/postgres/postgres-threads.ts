// Postgres adapter for the conversations port (src/assistant/ports.ts). Schema: src/postgres/schema.ts.
// Always through asUser: RLS is what keeps a conversation to its owner (B-15).
import { desc, eq, sql } from "drizzle-orm";
import { isUuid } from "../../postgres/database.ts";
import type { Database, Transact } from "../../postgres/database.ts";
import { assistantThreads } from "../../postgres/schema.ts";
import { MAX_QUESTIONS_PER_DAY } from "../limits.ts";
import type { AskOutcome, Threads } from "../ports.ts";

export class PostgresThreads implements Threads {
  private readonly transact: Transact;
  constructor(transact: Transact) {
    this.transact = transact;
  }

  async ask(threadId: string): Promise<AskOutcome> {
    if (!isUuid(threadId)) return "THREAD_NOT_FOUND";
    return this.transact(async (db) => {
      // Before counting it: a question in a conversation that is not theirs does not count.
      const theirs = await db.select({ id: assistantThreads.id }).from(assistantThreads).where(eq(assistantThreads.id, threadId));
      if (theirs.length === 0) return "THREAD_NOT_FOUND";
      // The database counts, one question of each person at a time: reading and then writing from here would let two pass.
      const { rows } = await db.execute<{ recorded: boolean }>(sql`select private.record_question(${MAX_QUESTIONS_PER_DAY}) as recorded`);
      if (!rows[0]!.recorded) return "QUESTION_LIMIT";
      await touch(db, threadId);
      return "recorded";
    });
  }

  async touch(threadId: string): Promise<boolean> {
    if (!isUuid(threadId)) return false;
    return this.transact((db) => touch(db, threadId));
  }

  async latest(): Promise<string | null> {
    return this.transact(async (db) => {
      const [last] = await db.select({ id: assistantThreads.id }).from(assistantThreads).orderBy(desc(assistantThreads.lastAskedAt)).limit(1);
      return last?.id ?? null;
    });
  }

  async start(): Promise<string> {
    // The owner comes from the session, never from an argument.
    return this.transact(async (db) => {
      // Not db.insert: it names every column, and the app may only write this one.
      const { rows } = await db.execute<{ id: string }>(sql`insert into public.assistant_threads (owner_id) values (private.user_id()) returning id`);
      return rows[0]!.id;
    });
  }
}

async function touch(db: Database, threadId: string): Promise<boolean> {
  // clock_timestamp: two questions in the same transaction still come in order.
  const { rowCount } = await db
    .update(assistantThreads)
    .set({ lastAskedAt: sql`clock_timestamp()` })
    .where(eq(assistantThreads.id, threadId));
  return rowCount === 1;
}
