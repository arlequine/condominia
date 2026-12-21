// Runs the account contract against Postgres, plus what only a real database can show: concurrency.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { describe, onTestFinished, test } from "vitest";
import { err, ok } from "../../catalog/types.ts";
import type { AuditEntryId, ResidentialId, SectionId, UserId } from "../../catalog/types.ts";
import { asUser, poolTransact } from "../../postgres/database.ts";
import { emptyDatabase, insertScope, insertSection, localPool, readAudit } from "../../postgres/test-support.ts";
import { describeAccountRepositoryContract } from "../accounts-repository.contract.ts";
import type { Account, AccountAuditEntry } from "../types.ts";
import { PostgresAccounts } from "./postgres-accounts.ts";

describeAccountRepositoryContract("PostgresAccounts under RLS", async (admin) => {
  const { client, transact } = await emptyDatabase();
  return {
    repo: new PostgresAccounts(asUser(transact, admin)),
    addUnit: async ({ unitId, subdivisionId, sectionId, residentialId }) => {
      await insertSection(client, sectionId, residentialId);
      await insertScope(client, admin, residentialId);
      await client.query("insert into public.subdivisions (id, section_id, name, normalized_name) values ($1, $2, $3, $3) on conflict do nothing", [
        subdivisionId,
        sectionId,
        `SUBDIVISION ${subdivisionId}`,
      ]);
      await client.query("insert into public.units (id, subdivision_id, label, normalized_label) values ($1, $2, $3, $3)", [
        unitId,
        subdivisionId,
        unitId.slice(0, 20),
      ]);
    },
    auditEntries: () => readAudit<AccountAuditEntry>(client),
  };
});

const id = <T extends string>() => randomUUID() as string as T;

const guardIn = (sectionId: SectionId, email: string): Account => ({
  id: id<UserId>(),
  email,
  assignment: { role: "guard", sectionId },
  status: "invited",
  activation: { codeHash: "hash(code)", expiresAt: new Date("2026-12-10T10:00:00") },
});

const invited = (account: Account): AccountAuditEntry => ({
  id: id<AuditEntryId>(),
  actorId: id<UserId>(),
  occurredAt: new Date(),
  action: "ACCOUNT_INVITED",
  accountId: account.id,
  assignment: account.assignment,
});

const changed = (account: Account, action: "ACCOUNT_ACTIVATED" | "ACCOUNT_DEACTIVATED"): AccountAuditEntry => ({
  id: id<AuditEntryId>(),
  actorId: account.id,
  occurredAt: new Date(),
  action,
  accountId: account.id,
});

// Two connections and real commits: here the rolled-back transaction of the contract would hide the race.
describe("PostgresAccounts · concurrency (R-14)", () => {
  async function committedSection() {
    const pool = localPool();
    const residentialId = id<ResidentialId>();
    const sectionId = id<SectionId>();
    onTestFinished(async () => {
      // The audit log is append-only, so its trigger is paused to clean up.
      await poolTransact(pool)(async (db) => {
        await db.execute(sql`alter table public.audit_entries disable trigger audit_entries_append_only`);
        await db.execute(sql`delete from public.audit_entries where account_id in (select id from public.accounts where section_id = ${sectionId})`);
        await db.execute(sql`alter table public.audit_entries enable trigger audit_entries_append_only`);
        await db.execute(sql`delete from public.accounts where section_id = ${sectionId}`);
        await db.execute(sql`delete from public.sections where id = ${sectionId}`);
        await db.execute(sql`delete from public.residentials where id = ${residentialId}`);
      });
      await pool.end();
    });
    await insertSection(pool, sectionId, residentialId);
    const countAudit = async (accounts: Account[]): Promise<number> => {
      const { rows } = await pool.query("select count(*)::int as n from public.audit_entries where account_id = any($1)", [accounts.map((a) => a.id)]);
      return rows[0].n;
    };
    return { repo: new PostgresAccounts(poolTransact(pool)), sectionId, email: `${randomUUID()}@correo.mx`, countAudit };
  }

  test("two simultaneous invitations to the same email: one is saved, the other is a conflict", async () => {
    const { repo, sectionId, email, countAudit } = await committedSection();
    const a = guardIn(sectionId, email);
    const b = guardIn(sectionId, email);
    const results = await Promise.all([repo.create(a, invited(a)), repo.create(b, invited(b))]);
    const sorted = results.sort((x, y) => Number(y.ok) - Number(x.ok));
    assert.deepEqual(sorted, [ok(undefined), err({ conflict: true })]);
    assert.equal(await countAudit([a, b]), 1);
  });

  test("activating and deactivating at once: one wins, the other is stale", async () => {
    const { repo, sectionId, email, countAudit } = await committedSection();
    const account = guardIn(sectionId, email);
    await repo.create(account, invited(account));
    const active: Account = { ...account, status: "active", activation: null };
    const deactivated: Account = { ...account, status: "deactivated", activation: null };

    const [first, second] = await Promise.all([
      repo.update(active, "invited", changed(account, "ACCOUNT_ACTIVATED")),
      repo.update(deactivated, "invited", changed(account, "ACCOUNT_DEACTIVATED")),
    ]);

    assert.deepEqual(first.ok ? [first, second] : [second, first], [ok(undefined), err({ stale: true })]);
    assert.deepEqual(await repo.findById(account.id), first.ok ? active : deactivated);
    assert.equal(await countAudit([account]), 2);
  });
});

describe("PostgresAccounts · infrastructure failures", () => {
  test("a violation that is not a taken email is thrown, not turned into a conflict", async () => {
    const { transact } = await emptyDatabase();
    const orphan = guardIn(id<SectionId>(), "leo@correo.mx");
    await assert.rejects(new PostgresAccounts(transact).create(orphan, invited(orphan)), { code: "23503" });
  });
});
