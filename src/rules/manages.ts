// Who changes the rules of a subdivision (R-02). The role is checked apart, before any lookup.
import { canManageSubdivision } from "../catalog/authorization.ts";
import type { Actor, SubdivisionId } from "../catalog/types.ts";
import type { SubdivisionLookup } from "./ports.ts";

/** False also if it does not exist: from outside, both look the same. */
export async function manages(actor: Actor, id: SubdivisionId, repo: SubdivisionLookup): Promise<boolean> {
  const location = await repo.findSubdivision(id);
  return location !== null && canManageSubdivision(actor, location);
}
