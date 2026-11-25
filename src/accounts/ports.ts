// Ports the account use cases need from the outside (spec §5.4).
import type { Clock } from "../catalog/ports.ts";
import type { AuditEntryId, Result, SectionId, SectionLocation, UnitId, UserId } from "../catalog/types.ts";
import type { Account, AccountAuditEntry, AccountStatus, UnitLocation } from "./types.ts";

export interface AccountRepository {
  findUnit(id: UnitId): Promise<UnitLocation | null>;
  findSection(id: SectionId): Promise<SectionLocation | null>;
  findById(id: UserId): Promise<Account | null>;
  findByEmail(normalizedEmail: string): Promise<Account | null>;
  /** Open accounts (invited or active) assigned there (R-07). */
  countOpenResidents(unitId: UnitId): Promise<number>;
  countOpenGuards(sectionId: SectionId): Promise<number>;
  /** Atomic with its audit entry (R-13). If the email already exists (R-06, R-14), returns the conflict and saves nothing. */
  create(account: Account, audit: AccountAuditEntry): Promise<Result<void, { conflict: true }>>;
  /** Atomic with its audit entry. Saves only if the account is still `expected`; otherwise `stale`, nothing saved (R-14). */
  update(account: Account, expected: AccountStatus, audit: AccountAuditEntry): Promise<Result<void, { stale: true }>>;
}

export interface ActivationCodes {
  /** A new random code and its hash. */
  issue(): { code: string; codeHash: string };
  matches(code: string, codeHash: string): boolean;
}

/** Queues the email with the code (S-03). */
export interface InvitationSender {
  send(email: string, code: string): Promise<void>;
}

export interface AccountDeps {
  repo: AccountRepository;
  codes: ActivationCodes;
  sender: InvitationSender;
  ids: { newAccountId(): UserId; newAuditEntryId(): AuditEntryId };
  clock: Clock;
}
