import type { AccountAuditEntry, AccountStatus } from "../accounts/types.ts";
import type { AuditEntry, SubdivisionId, UnitId, UserId } from "../catalog/types.ts";
import type { RuleAuditEntry } from "../rules/types.ts";

/** `page` is the one given, which may not be the one asked for (C-06). */
export interface Paged<T> {
  rows: T[];
  total: number;
  page: number;
  pages: number;
}

export interface Counts {
  subdivisions: number;
  units: number;
  activeAccounts: number;
  invitations: number;
}

export interface SubdivisionRow {
  id: SubdivisionId;
  name: string;
  section: string;
  residential: string;
  units: number;
}

export interface UnitRow {
  id: UnitId;
  label: string;
  subdivision: string;
  section: string;
}

/** Only this: never the activation code nor its hash (C-04). */
export interface AccountRow {
  id: UserId;
  email: string;
  role: "resident" | "guard";
  status: AccountStatus;
  unit: string | null; // of a resident
  subdivision: string | null; // of a resident
  section: string;
}

export interface ActivityItem {
  id: string;
  action: (AuditEntry | AccountAuditEntry | RuleAuditEntry)["action"];
  occurredAt: Date;
  subject: string; // a subdivision, a rulebook or article with its subdivision, or the email of an account
  units: number | null; // of a batch
}
