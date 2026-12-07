// In-memory adapters for the account ports (spec §5.4). The Postgres repository is in ../postgres/.
// The clock is the one from the catalog: one fake per port, not one per module.
export { FixedClock } from "../../catalog/in-memory/in-memory-catalog.ts";
import { err, ok } from "../../catalog/types.ts";
import type { AuditEntryId, Result, SectionId, SectionLocation, UnitId, UserId } from "../../catalog/types.ts";
import type { AccountRepository, ActivationCodes, InvitationSender } from "../ports.ts";
import type { Account, AccountAuditEntry, AccountStatus, UnitLocation } from "../types.ts";

/** Each write checks and stores in one synchronous step, like a transaction with a UNIQUE constraint (R-14). */
export class InMemoryAccounts implements AccountRepository {
  private readonly units = new Map<UnitId, UnitLocation>();
  private readonly sections = new Map<SectionId, SectionLocation>();
  private readonly accounts = new Map<UserId, Account>();
  private readonly audit: AccountAuditEntry[] = [];

  addUnit(location: UnitLocation): void {
    this.units.set(location.unitId, location);
    this.sections.set(location.sectionId, { sectionId: location.sectionId, residentialId: location.residentialId });
  }

  async findUnit(id: UnitId): Promise<UnitLocation | null> {
    return this.units.get(id) ?? null;
  }

  async findSection(id: SectionId): Promise<SectionLocation | null> {
    return this.sections.get(id) ?? null;
  }

  async findById(id: UserId): Promise<Account | null> {
    return this.accounts.get(id) ?? null;
  }

  async findByEmail(normalizedEmail: string): Promise<Account | null> {
    return [...this.accounts.values()].find((a) => a.email === normalizedEmail) ?? null;
  }

  async countOpenResidents(unitId: UnitId): Promise<number> {
    return this.open().filter((a) => a.assignment.role === "resident" && a.assignment.unitId === unitId).length;
  }

  async countOpenGuards(sectionId: SectionId): Promise<number> {
    return this.open().filter((a) => a.assignment.role === "guard" && a.assignment.sectionId === sectionId).length;
  }

  async create(account: Account, audit: AccountAuditEntry): Promise<Result<void, { conflict: true }>> {
    if ([...this.accounts.values()].some((a) => a.email === account.email)) return err({ conflict: true });
    this.accounts.set(account.id, account);
    this.audit.push(audit);
    return ok(undefined);
  }

  async update(account: Account, expected: AccountStatus, audit: AccountAuditEntry): Promise<Result<void, { stale: true }>> {
    if (this.accounts.get(account.id)?.status !== expected) return err({ stale: true });
    this.accounts.set(account.id, account);
    this.audit.push(audit);
    return ok(undefined);
  }

  // --- Read helpers for tests (not part of the ports) ---

  auditEntries(): AccountAuditEntry[] {
    return [...this.audit];
  }

  private open(): Account[] {
    return [...this.accounts.values()].filter((a) => a.status !== "deactivated");
  }
}

/** Predictable codes for tests: "code-1", "code-2"… The hash is visibly different from the code. */
export class FakeActivationCodes implements ActivationCodes {
  private next = 1;
  issue(): { code: string; codeHash: string } {
    const code = `code-${this.next++}`;
    return { code, codeHash: `hash(${code})` };
  }
  matches(code: string, codeHash: string): boolean {
    return codeHash === `hash(${code})`;
  }
}

/** Records every email it is asked to send. */
export class RecordingSender implements InvitationSender {
  readonly sent: { email: string; code: string }[] = [];
  async send(email: string, code: string): Promise<void> {
    this.sent.push({ email, code });
  }
}

export class SequentialAccountIds {
  private next = 1;
  newAccountId(): UserId {
    return `user-${this.next++}` as UserId;
  }
  newAuditEntryId(): AuditEntryId {
    return `audit-${this.next++}` as AuditEntryId;
  }
}
