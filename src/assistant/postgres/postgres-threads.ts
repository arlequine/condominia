// Postgres adapter for the conversations port (src/assistant/ports.ts). Schema: supabase/migrations/*_assistant_threads.sql.
// Always through asUser: RLS is what keeps a conversation to its owner (B-15).
import { isUuid } from "../../postgres/database.ts";
import type { Transact } from "../../postgres/database.ts";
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
      const { rowCount } = await db.query("update public.assistant_threads set last_asked_at = clock_timestamp() where id = $1", [threadId]);
      return rowCount === 1;
    });
  }

  async latest(): Promise<string | null> {
    return this.transact(async (db) => {
      const { rows } = await db.query<{ id: string }>("select id from public.assistant_threads order by last_asked_at desc limit 1");
      return rows[0]?.id ?? null;
    });
  }

  async start(): Promise<string> {
    // The owner comes from the session, never from an argument.
    return this.transact(async (db) => {
      const { rows } = await db.query<{ id: string }>(
        "insert into public.assistant_threads (owner_id) values (private.user_id()) returning id",
      );
      return rows[0]!.id;
    });
  }
}
