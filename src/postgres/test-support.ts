// Helpers for the integration tests. The URL is fixed on purpose: these tests empty tables
// (inside a transaction that is rolled back), so they must never reach another database.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Client, Pool } from "pg";
import type { ClientBase } from "pg";
import { onTestFinished } from "vitest";
import type { ResidentialId, SectionId, UserId } from "../catalog/types.ts";
import { poolTransact, withoutParameters } from "./database.ts";
import type { Transact } from "./database.ts";

/** What tests prepare and check on their own is plain SQL: it must not depend on what they test. */
export type Queryable = Pick<ClientBase, "query">;

const LOCAL_DATABASE = "postgresql://postgres:postgres@127.0.0.1:54330/condominia";

/** In a Worker, closing a connection also fails what was still waiting to read from it. Any other error is one. */
function closedByUs(error: Error): void {
  if (error.message !== "This socket has been closed.") throw error;
}

function open(connectionString: string, max: number): Pool {
  return new Pool({ connectionString, max }).on("error", closedByUs);
}

export function localPool(max = 10): Pool {
  return open(LOCAL_DATABASE, max);
}

/** Connected as the app is: with almost no permissions of its own (ADR-0026). */
export function serverPool(max = 10): Pool {
  return open(LOCAL_DATABASE.replace("postgres:postgres", "condominia_server:condominia"), max);
}

/** An empty database for the current test. */
export async function emptyDatabase(): Promise<{ client: Client; transact: Transact }> {
  const database = await seededDatabase();
  await database.client.query("truncate public.residentials, public.accounts, public.admin_scopes, public.audit_entries cascade");
  return database;
}

/**
 * The database as it is, with the seed, for the current test. Everything runs inside one transaction that is rolled
 * back at the end, so nothing is left behind; each transaction of the adapter becomes a savepoint.
 */
export async function seededDatabase(): Promise<{ client: Client; transact: Transact }> {
  const client = new Client({ connectionString: LOCAL_DATABASE }).on("error", closedByUs);
  await client.connect();
  // Closing the connection rolls back.
  onTestFinished(() => client.end());
  await client.query("begin");

  const transact: Transact = async (work) => {
    await client.query("savepoint work");
    try {
      const value = await work(drizzle(client));
      await client.query("release savepoint work");
      // `asUser` changes role until the transaction ends, and here it does not end yet.
      await client.query("reset role");
      return value;
    } catch (error) {
      await client.query("rollback to savepoint work");
      throw withoutParameters(error);
    }
  };
  return { client, transact };
}

export async function insertSection(db: Queryable, sectionId: SectionId, residentialId: ResidentialId): Promise<void> {
  await db.query("insert into public.residentials (id, name) values ($1, 'Residencial') on conflict do nothing", [residentialId]);
  await db.query("insert into public.sections (id, residential_id, name, normalized_name) values ($1, $2, $3, $3) on conflict do nothing", [
    sectionId,
    residentialId,
    `SECTION ${randomUUID()}`,
  ]);
}

/** Makes the user an admin of the residential. */
export async function insertScope(db: Queryable, userId: UserId, residentialId: ResidentialId): Promise<void> {
  await db.query("insert into auth.users (id, email) values ($1, $1::uuid::text) on conflict do nothing", [userId]);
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

/** Deletes what a concurrency test committed. The audit log is append-only, so its trigger is paused meanwhile. */
export async function deleteResidential(pool: Pool, residentialId: ResidentialId): Promise<void> {
  const sections = sql`select id from public.sections where residential_id = ${residentialId}`;
  const subdivisions = sql`select id from public.subdivisions where section_id in (${sections})`;
  await poolTransact(pool)(async (db) => {
    await db.execute(sql`alter table public.audit_entries disable trigger audit_entries_append_only`);
    await db.execute(sql`delete from public.audit_entries where subdivision_id in (${subdivisions})`);
    await db.execute(sql`alter table public.audit_entries enable trigger audit_entries_append_only`);
    for (const table of ["rule_chunks", "rule_articles", "rulebooks", "units"]) {
      await db.execute(sql`delete from ${sql.identifier(table)} where subdivision_id in (${subdivisions})`);
    }
    await db.execute(sql`delete from public.subdivisions where section_id in (${sections})`);
    await db.execute(sql`delete from public.sections where residential_id = ${residentialId}`);
    await db.execute(sql`delete from public.residentials where id = ${residentialId}`);
  });
}
