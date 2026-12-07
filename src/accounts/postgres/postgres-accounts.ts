// Postgres adapter for the account repository (spec HU-02 §5.4). Schema: supabase/migrations/.
import { selectSection } from "../../catalog/postgres/postgres-catalog.ts";
import { err, ok } from "../../catalog/types.ts";
import type { Result, SectionId, SectionLocation, UnitId, UserId } from "../../catalog/types.ts";
import { isUuid, violatesUnique } from "../../postgres/database.ts";
import type { Queryable, Transact } from "../../postgres/database.ts";
import type { AccountRepository } from "../ports.ts";
import type { Account, AccountAuditEntry, AccountStatus, UnitLocation } from "../types.ts";

/** A row of public.accounts. Its CHECK constraints are what make the casts in `toAccount` safe. */
interface AccountRow {
  id: UserId;
  email: string;
  role: "resident" | "guard";
  unit_id: UnitId | null;
  section_id: SectionId | null;
  status: AccountStatus;
  code_hash: string | null;
  code_expires_at: Date | null;
}

export class PostgresAccounts implements AccountRepository {
  private readonly transact: Transact;
  constructor(transact: Transact) {
    this.transact = transact;
  }

  async findUnit(id: UnitId): Promise<UnitLocation | null> {
    if (!isUuid(id)) return null;
    return this.transact(async (db) => {
      const { rows } = await db.query<UnitLocation>(
        `select u.id as "unitId", d.id as "subdivisionId", s.id as "sectionId", s.residential_id as "residentialId"
         from public.units u
         join public.subdivisions d on d.id = u.subdivision_id
         join public.sections s on s.id = d.section_id
         where u.id = $1`,
        [id],
      );
      return rows[0] ?? null;
    });
  }

  async findSection(id: SectionId): Promise<SectionLocation | null> {
    return this.transact((db) => selectSection(db, id));
  }

  async findById(id: UserId): Promise<Account | null> {
    if (!isUuid(id)) return null;
    return this.transact((db) => selectAccount(db, "id = $1", id));
  }

  async findByEmail(normalizedEmail: string): Promise<Account | null> {
    return this.transact((db) => selectAccount(db, "email = $1", normalizedEmail));
  }

  async countOpenResidents(unitId: UnitId): Promise<number> {
    return this.transact((db) => countOpen(db, "unit_id = $1", unitId));
  }

  async countOpenGuards(sectionId: SectionId): Promise<number> {
    return this.transact((db) => countOpen(db, "section_id = $1", sectionId));
  }

  async create(account: Account, audit: AccountAuditEntry): Promise<Result<void, { conflict: true }>> {
    try {
      await this.transact(async (db) => {
        await db.query(
          `insert into public.accounts (id, email, role, unit_id, section_id, status, code_hash, code_expires_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          accountValues(account),
        );
        await insertAudit(db, audit);
      });
      return ok(undefined);
    } catch (error) {
      if (violatesUnique(error, "accounts_email_key")) return err({ conflict: true });
      throw error;
    }
  }

  async update(account: Account, expected: AccountStatus, audit: AccountAuditEntry): Promise<Result<void, { stale: true }>> {
    return this.transact(async (db) => {
      // The status check and the write are one statement: a concurrent update waits here and then matches no row.
      const { rowCount } = await db.query(
        `update public.accounts
         set email = $2, role = $3, unit_id = $4, section_id = $5, status = $6, code_hash = $7, code_expires_at = $8
         where id = $1 and status = $9`,
        [...accountValues(account), expected],
      );
      if (rowCount === 0) return err({ stale: true });
      await insertAudit(db, audit);
      return ok(undefined);
    });
  }
}

async function selectAccount(db: Queryable, condition: "id = $1" | "email = $1", value: string): Promise<Account | null> {
  const { rows } = await db.query<AccountRow>(`select * from public.accounts where ${condition}`, [value]);
  return rows[0] ? toAccount(rows[0]) : null;
}

async function countOpen(db: Queryable, condition: "unit_id = $1" | "section_id = $1", value: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `select count(*)::int as n from public.accounts where ${condition} and status <> 'deactivated'`,
    [value],
  );
  return rows[0]!.n;
}

function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    email: row.email,
    assignment:
      row.role === "resident" ? { role: "resident", unitId: row.unit_id! } : { role: "guard", sectionId: row.section_id! },
    status: row.status,
    activation: row.code_hash === null ? null : { codeHash: row.code_hash, expiresAt: row.code_expires_at! },
  };
}

function accountValues({ id, email, assignment, status, activation }: Account): unknown[] {
  return [
    id,
    email,
    assignment.role,
    assignment.role === "resident" ? assignment.unitId : null,
    assignment.role === "guard" ? assignment.sectionId : null,
    status,
    activation?.codeHash ?? null,
    activation?.expiresAt ?? null,
  ];
}

async function insertAudit(db: Queryable, audit: AccountAuditEntry): Promise<void> {
  const details = audit.action === "ACCOUNT_INVITED" ? { assignment: audit.assignment } : {};
  await db.query(
    `insert into public.audit_entries (id, actor_id, occurred_at, action, account_id, details)
     values ($1, $2, $3, $4, $5, $6)`,
    [audit.id, audit.actorId, audit.occurredAt, audit.action, audit.accountId, details],
  );
}
