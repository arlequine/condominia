// What a logged-in person can do right now (specs/acceso.md). Decided on every request, not at login (L-03).
import type { AccountStatus } from "../accounts/types.ts";
import type { Actor, AdminScope, UserId } from "../catalog/types.ts";

export type Access = { kind: "granted"; actor: Actor } | { kind: "deactivated" } | { kind: "none" };

/** What the database knows about the person. */
export interface Profile {
  account: { role: "resident" | "guard"; status: AccountStatus } | null;
  scopes: AdminScope[];
}

/** L-04. Having an account comes first: a deactivated one is never made up for by a scope. */
export function accessOf(userId: UserId, { account, scopes }: Profile): Access {
  if (account === null) {
    return scopes.length > 0 ? { kind: "granted", actor: { id: userId, role: "admin", scopes } } : { kind: "none" };
  }
  if (account.status === "active") return { kind: "granted", actor: { id: userId, role: account.role, scopes: [] } };
  return account.status === "deactivated" ? { kind: "deactivated" } : { kind: "none" };
}
