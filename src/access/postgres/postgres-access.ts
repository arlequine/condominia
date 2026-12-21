// What the database knows about the current user. `transact` must come from `asUser`.
import { sql } from "drizzle-orm";
import type { AdminScope } from "../../catalog/types.ts";
import type { Transact } from "../../postgres/database.ts";
import { adminScopes } from "../../postgres/schema.ts";
import type { Profile } from "../access.ts";

export async function findProfile(transact: Transact): Promise<Profile> {
  return transact(async (db) => {
    const account = await db.execute<NonNullable<Profile["account"]>>(sql`select role, status from private.own_account()`);
    const scopes = await db.select().from(adminScopes);
    return { account: account.rows[0] ?? null, scopes: scopes.map(toScope) };
  });
}

/** A CHECK of the table makes sure exactly one is set. */
function toScope(row: typeof adminScopes.$inferSelect): AdminScope {
  if (row.residentialId !== null) return { kind: "residential", id: row.residentialId };
  if (row.sectionId !== null) return { kind: "section", id: row.sectionId };
  return { kind: "subdivision", id: row.subdivisionId! };
}
