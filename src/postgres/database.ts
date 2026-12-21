// What the Postgres adapters share. Business outcomes are values; any other database error is thrown.
import { sql } from "drizzle-orm";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { drizzle } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DatabaseError } from "pg";
import type { Pool } from "pg";
import type { UserId } from "../catalog/types.ts";

/** One connection, inside a transaction. */
export type Database = NodePgDatabase;

/** Runs the work in one transaction: if it throws, nothing is saved. */
export type Transact = <T>(work: (db: Database) => Promise<T>) => Promise<T>;

/**
 * Drizzle wraps what Postgres says in an error whose message has the parameters of the query: emails, questions, hashes
 * of codes. Errors are logged, and those must never be (RNF-05, B-14 of the assistant).
 */
export function withoutParameters(error: unknown): unknown {
  return error instanceof DrizzleQueryError ? error.cause : error;
}

export function poolTransact(pool: Pool): Transact {
  return async (work) => {
    const client = await pool.connect();
    let broken = false;
    const markBroken = () => {
      broken = true;
    };
    // While the client is out of the pool, nobody else listens: without this, a dropped connection kills the process.
    client.on("error", markBroken);
    try {
      await client.query("begin");
      const value = await work(drizzle(client));
      await client.query("commit");
      return value;
    } catch (error) {
      // If even the rollback fails, the connection must not go back to the pool.
      await client.query("rollback").catch(markBroken);
      throw withoutParameters(error);
    } finally {
      // A broken client may still report errors while it closes.
      if (!broken) client.off("error", markBroken);
      client.release(broken);
    }
  };
}

/**
 * The same transactions, on behalf of a user: RLS decides what they see and change (specs/rnf-05-aislamiento.md).
 * The connection itself bypasses RLS, so whatever serves a user's request must go through here.
 */
export function asUser(transact: Transact, userId: UserId): Transact {
  return (work) =>
    transact(async (db) => {
      // `true`: only until the transaction ends, so the next user of the connection does not inherit it.
      await db.execute(sql`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId })}, true), set_config('role', 'condominia_app', true)`);
      return work(db);
    });
}

const UNIQUE_VIOLATION = "23505";

export function violatesUnique(error: unknown, constraint: string): boolean {
  return error instanceof DatabaseError && error.code === UNIQUE_VIOLATION && error.constraint === constraint;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Ids come from outside. Postgres fails on a malformed UUID, but for the domain it is just an id that does not exist. */
export function isUuid(id: string): boolean {
  return UUID.test(id);
}
