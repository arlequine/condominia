// Postgres adapter for the conversations port (src/assistant/ports.ts). Schema: supabase/migrations/*_assistant_threads.sql.
// Always through asUser: RLS is what keeps a conversation to its owner (B-15).
import { desc, eq, sql } from "drizzle-orm";
import { isUuid } from "../../postgres/database.ts";
import type { Transact } from "../../postgres/database.ts";
import { assistantThreads } from "../../postgres/schema.ts";
import type { Threads } from "../ports.ts";

export class PostgresThreads implements Threads {
  private readonly transact: Transact;
  constructor(transact: Transact) {
    this.transact = transact;
  }

  async touch(threadId: string): Promise<boolean> {
    if (!isUuid(threadId)) return false;
    // clock_timestamp: two questions in the same transaction still come in order.
    return this.transact(async (db) => {
      const { rowCount } = await db
        .update(assistantThreads)
        .set({ lastAskedAt: sql`clock_timestamp()` })
        .where(eq(assistantThreads.id, threadId));
      return rowCount === 1;
    });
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
