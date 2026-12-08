// What the database knows about the current user. `transact` must come from `asUser`.
import type { AdminScope, ResidentialId, SectionId, SubdivisionId } from "../../catalog/types.ts";
import type { Transact } from "../../postgres/database.ts";
import type { Profile } from "../access.ts";

interface ScopeRow {
  residential_id: ResidentialId | null;
  section_id: SectionId | null;
  subdivision_id: SubdivisionId | null;
}

export async function findProfile(transact: Transact): Promise<Profile> {
  return transact(async (db) => {
    const account = await db.query<NonNullable<Profile["account"]>>("select role, status from private.own_account()");
    const scopes = await db.query<ScopeRow>("select residential_id, section_id, subdivision_id from public.admin_scopes");
    return { account: account.rows[0] ?? null, scopes: scopes.rows.map(toScope) };
  });
}

/** A CHECK of the table makes sure exactly one is set. */
function toScope(row: ScopeRow): AdminScope {
  if (row.residential_id !== null) return { kind: "residential", id: row.residential_id };
  if (row.section_id !== null) return { kind: "section", id: row.section_id };
  return { kind: "subdivision", id: row.subdivision_id! };
}
