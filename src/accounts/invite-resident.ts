// Invite a resident to a unit (spec §5.2, §5.5).
import { ok } from "../catalog/types.ts";
import type { Actor, Result, UnitId, UserId } from "../catalog/types.ts";
import type { AccountDeps } from "./ports.ts";
import type { Account, Assignment } from "./types.ts";

/** R-08: the code expires 72 hours after the invitation. */
const ACTIVATION_TTL_MS = 72 * 60 * 60 * 1000;

export interface InviteResidentCommand {
  actor: Actor;
  unitId: UnitId;
  email: string;
}

/** What a successful invitation returns. It never includes the code (R-12). */
export interface AccountInvited {
  accountId: UserId;
  email: string;
  assignment: Assignment;
  expiresAt: Date;
}

export type InviteError = { type: string; message: string };

export async function inviteResident(
  cmd: InviteResidentCommand,
  deps: AccountDeps,
): Promise<Result<AccountInvited, InviteError>> {
  const { code, codeHash } = deps.codes.issue();
  const now = deps.clock.now();
  const expiresAt = new Date(now.getTime() + ACTIVATION_TTL_MS);
  const account: Account = {
    id: deps.ids.newAccountId(),
    email: cmd.email,
    assignment: { role: "resident", unitId: cmd.unitId },
    status: "invited",
    activation: { codeHash, expiresAt },
  };
  await deps.repo.create(account, {
    id: deps.ids.newAuditEntryId(),
    actorId: cmd.actor.id,
    occurredAt: now,
    action: "ACCOUNT_INVITED",
    accountId: account.id,
    assignment: account.assignment,
  });
  await deps.sender.send(account.email, code);
  return ok({ accountId: account.id, email: account.email, assignment: account.assignment, expiresAt });
}
