// Helpers for the integration tests. The URL is fixed on purpose: these tests empty tables
// (inside a transaction that is rolled back), so they must never reach another database.
import { randomUUID } from "node:crypto";
import { Client, Pool } from "pg";
import { onTestFinished } from "vitest";
import type { ResidentialId, SectionId, UserId } from "../catalog/types.ts";
import type { Queryable, Transact } from "./database.ts";

const LOCAL_DATABASE = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export function localPool(max = 10): Pool {
  return new Pool({ connectionString: LOCAL_DATABASE, max });
}

/**
 * An empty database for the current test. Everything runs inside one transaction that is rolled back at
 * the end, so nothing is left behind; each transaction of the adapter becomes a savepoint.
 */
export async function emptyDatabase(): Promise<{ client: Client; transact: Transact }> {
  const client = new Client({ connectionString: LOCAL_DATABASE });
  await client.connect();
  // Closing the connection rolls back.
  onTestFinished(() => client.end());
  await client.query("begin");
  await client.query("truncate public.residentials, public.accounts, public.admin_scopes, public.audit_entries cascade");

  const transact: Transact = async (work) => {
    await client.query("savepoint work");
    try {
      const value = await work(client);
      await client.query("release savepoint work");
      // `asUser` changes role until the transaction ends, and here it does not end yet.
      await client.query("reset role");
      return value;
    } catch (error) {
      await client.query("rollback to savepoint work");
      throw error;
    }
  };
  return { client, transact };
}

export async function insertSection(db: Queryable, sectionId: SectionId, residentialId: ResidentialId): Promise<void> {
  await db.query("insert into public.residentials (id, name) values ($1, 'Residencial') on conflict do nothing", [residentialId]);
  await db.query(
    "insert into public.sections (id, residential_id, name, normalized_name) values ($1, $2, $3, $3) on conflict do nothing",
    [sectionId, residentialId, `SECTION ${randomUUID()}`],
  );
}

/** Makes the user an admin of the residential. */
export async function insertScope(db: Queryable, userId: UserId, residentialId: ResidentialId): Promise<void> {
  await db.query("insert into auth.users (id) values ($1) on conflict do nothing", [userId]);
  await db.query("insert into public.admin_scopes (user_id, residential_id) values ($1, $2) on conflict do nothing", [userId, residentialId]);
}

/** The audit log as the domain sees it, in insertion order. */
export async function readAudit<Entry>(db: Queryable): Promise<Entry[]> {
  const { rows } = await db.query("select * from public.audit_entries order by seq");
  return rows.map((row) => {
    const objects = { sectionId: row.section_id, subdivisionId: row.subdivision_id, accountId: row.account_id };
    const present = Object.fromEntries(Object.entries(objects).filter(([, id]) => id !== null));
    return { id: row.id, actorId: row.actor_id, occurredAt: row.occurred_at, action: row.action, ...present, ...row.details };
  });
}
