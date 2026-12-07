// What the Postgres adapters share. Business outcomes are values; any other database error is thrown.
import { DatabaseError } from "pg";
import type { ClientBase, Pool } from "pg";

export type Queryable = Pick<ClientBase, "query">;

/** Runs the work in one transaction: if it throws, nothing is saved. */
export type Transact = <T>(work: (db: Queryable) => Promise<T>) => Promise<T>;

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
      const value = await work(client);
      await client.query("commit");
      return value;
    } catch (error) {
      // If even the rollback fails, the connection must not go back to the pool.
      await client.query("rollback").catch(markBroken);
      throw error;
    } finally {
      // A broken client may still report errors while it closes.
      if (!broken) client.off("error", markBroken);
      client.release(broken);
    }
  };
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
