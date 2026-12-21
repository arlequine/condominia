// Postgres adapter for the account repository (spec HU-02 §5.4). Schema: src/postgres/schema.ts.
import { and, count, eq, ne } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { selectSection } from "../../catalog/postgres/postgres-catalog.ts";
import { err, ok } from "../../catalog/types.ts";
import type { Result, SectionId, SectionLocation, UnitId, UserId } from "../../catalog/types.ts";
import { isUuid, violatesUnique } from "../../postgres/database.ts";
import type { Database, Transact } from "../../postgres/database.ts";
import { accounts, auditEntries, sections, subdivisions, units } from "../../postgres/schema.ts";
import type { AccountRepository } from "../ports.ts";
import type { Account, AccountAuditEntry, AccountStatus, UnitLocation } from "../types.ts";

export class PostgresAccounts implements AccountRepository {
  private readonly transact: Transact;
  constructor(transact: Transact) {
    this.transact = transact;
  }

  async findUnit(id: UnitId): Promise<UnitLocation | null> {
    if (!isUuid(id)) return null;
    return this.transact(async (db) => {
      const [unit] = await db
        .select({ unitId: units.id, subdivisionId: subdivisions.id, sectionId: sections.id, residentialId: sections.residentialId })
        .from(units)
        .innerJoin(subdivisions, eq(subdivisions.id, units.subdivisionId))
        .innerJoin(sections, eq(sections.id, subdivisions.sectionId))
        .where(eq(units.id, id));
      return unit ?? null;
    });
  }

  async findSection(id: SectionId): Promise<SectionLocation | null> {
    return this.transact((db) => selectSection(db, id));
  }

  async findById(id: UserId): Promise<Account | null> {
    if (!isUuid(id)) return null;
    return this.transact((db) => selectAccount(db, eq(accounts.id, id)));
  }

  async findByEmail(normalizedEmail: string): Promise<Account | null> {
    return this.transact((db) => selectAccount(db, eq(accounts.email, normalizedEmail)));
  }

  async countOpenResidents(unitId: UnitId): Promise<number> {
    return this.transact((db) => countOpen(db, eq(accounts.unitId, unitId)));
  }

  async countOpenGuards(sectionId: SectionId): Promise<number> {
    return this.transact((db) => countOpen(db, eq(accounts.sectionId, sectionId)));
  }

  async create(account: Account, audit: AccountAuditEntry): Promise<Result<void, { conflict: true }>> {
    try {
      await this.transact(async (db) => {
        await db.insert(accounts).values(toRow(account));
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
      const { id, ...changes } = toRow(account);
      const { rowCount } = await db
        .update(accounts)
        .set(changes)
        .where(and(eq(accounts.id, id), eq(accounts.status, expected)));
      if (rowCount === 0) return err({ stale: true });
      await insertAudit(db, audit);
      return ok(undefined);
    });
  }
}

/** Its CHECK constraints are what make the assertions in `toAccount` safe. */
type AccountRow = typeof accounts.$inferSelect;

async function selectAccount(db: Database, condition: SQL): Promise<Account | null> {
  const [row] = await db.select().from(accounts).where(condition);
  return row ? toAccount(row) : null;
}

async function countOpen(db: Database, condition: SQL): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(accounts)
    .where(and(condition, ne(accounts.status, "deactivated")));
  return row!.n;
}

function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    email: row.email,
    assignment: row.role === "resident" ? { role: "resident", unitId: row.unitId! } : { role: "guard", sectionId: row.sectionId! },
    status: row.status,
    activation: row.codeHash === null ? null : { codeHash: row.codeHash, expiresAt: row.codeExpiresAt! },
  };
}

function toRow({ id, email, assignment, status, activation }: Account): AccountRow {
  return {
    id,
    email,
    role: assignment.role,
    unitId: assignment.role === "resident" ? assignment.unitId : null,
    sectionId: assignment.role === "guard" ? assignment.sectionId : null,
    status,
    codeHash: activation?.codeHash ?? null,
    codeExpiresAt: activation?.expiresAt ?? null,
  };
}

async function insertAudit(db: Database, audit: AccountAuditEntry): Promise<void> {
  const { id, actorId, occurredAt, action, accountId } = audit;
  const details = audit.action === "ACCOUNT_INVITED" ? { assignment: audit.assignment } : {};
  await db.insert(auditEntries).values({ id, actorId, occurredAt, action, accountId, details });
}
