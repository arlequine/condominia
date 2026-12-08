// The only way for a page to reach Postgres is on behalf of a user: the connection itself bypasses RLS.
import "server-only";
import { Pool } from "pg";
import type { UserId } from "../catalog/types.ts";
import { asUser, poolTransact } from "../postgres/database.ts";
import type { Transact } from "../postgres/database.ts";
import { env } from "./env.ts";

// In development, Next.js reloads this module on every change; without this, each reload would open another pool.
const shared = globalThis as { condominiaPool?: Pool };

function pool(): Pool {
  if (!shared.condominiaPool) {
    shared.condominiaPool = new Pool({ connectionString: env("DATABASE_URL") });
    // An idle connection that drops is replaced; unheard, the error would stop the server.
    shared.condominiaPool.on("error", (error) => console.error("Conexión inactiva perdida:", error.message));
  }
  return shared.condominiaPool;
}

export function transactAs(userId: UserId): Transact {
  return asUser(poolTransact(pool()), userId);
}
