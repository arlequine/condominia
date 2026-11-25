// Domain types for HU-02 (spec §5.1). Terms follow the spec glossary (§2).
import type { AuditEntryId, ResidentialId, SectionId, SubdivisionId, UnitId, UserId } from "../catalog/types.ts";

export type AccountStatus = "invited" | "active" | "deactivated";

export type Assignment = { role: "resident"; unitId: UnitId } | { role: "guard"; sectionId: SectionId };

export interface Account {
  id: UserId; // an account is the user: its id is the Actor.id of HU-01
  email: string; // normalized form (R-05)
  assignment: Assignment;
  status: AccountStatus;
  activation: { codeHash: string; expiresAt: Date } | null; // null once it no longer works (R-09, R-10)
}

/** Where a unit sits (extends §5.2 of HU-01). */
export interface UnitLocation {
  unitId: UnitId;
  subdivisionId: SubdivisionId;
  sectionId: SectionId;
  residentialId: ResidentialId;
}

export type AccountAuditEntry =
  | {
      id: AuditEntryId;
      actorId: UserId;
      occurredAt: Date;
      action: "ACCOUNT_INVITED";
      accountId: UserId;
      assignment: Assignment;
    }
  | { id: AuditEntryId; actorId: UserId; occurredAt: Date; action: "ACCOUNT_ACTIVATED"; accountId: UserId }
  | { id: AuditEntryId; actorId: UserId; occurredAt: Date; action: "ACCOUNT_DEACTIVATED"; accountId: UserId };
