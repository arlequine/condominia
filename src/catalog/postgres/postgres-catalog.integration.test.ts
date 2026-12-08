// Runs the catalog contract against Postgres, plus what only a real database can show: concurrency.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { describe, onTestFinished, test, vi } from "vitest";
import { asUser, poolTransact } from "../../postgres/database.ts";
import { emptyDatabase, insertScope, insertSection, localPool, readAudit } from "../../postgres/test-support.ts";
import { describeCatalogRepositoryContract } from "../catalog-repository.contract.ts";
import { err, ok } from "../types.ts";
import type { AuditEntry, AuditEntryId, ResidentialId, SectionId, Subdivision, SubdivisionId, Unit, UnitId, UserId } from "../types.ts";
import { PostgresCatalog } from "./postgres-catalog.ts";

describeCatalogRepositoryContract("PostgresCatalog under RLS", async (admin) => {
  const { client, transact } = await emptyDatabase();
  return {
    repo: new PostgresCatalog(asUser(transact, admin)),
    addSection: async (sectionId, residentialId) => {
      await insertSection(client, sectionId, residentialId);
      await insertScope(client, admin, residentialId);
    },
    auditEntries: () => readAudit<AuditEntry>(client),
  };
});

const id = <T extends string>() => randomUUID() as string as T;

const subdivisionIn = (sectionId: SectionId): Subdivision => ({
  id: id<SubdivisionId>(),
  sectionId,
  name: "Los Robles",
  normalizedName: "LOS ROBLES",
});

const created = (s: Subdivision): AuditEntry => ({
  id: id<AuditEntryId>(),
  actorId: id<UserId>(),
  occurredAt: new Date(),
  action: "SUBDIVISION_CREATED",
  subdivisionId: s.id,
  sectionId: s.sectionId,
  name: s.name,
});

const batchOf = (subdivisionId: SubdivisionId, labels: string[]): [Unit[], AuditEntry] => [
  labels.map((label) => ({ id: id<UnitId>(), subdivisionId, label, normalizedLabel: label })),
  { id: id<AuditEntryId>(), actorId: id<UserId>(), occurredAt: new Date(), action: "UNIT_BATCH_CREATED", subdivisionId, labels },
];

/** Deletes what a concurrency test committed. The audit log is append-only, so its trigger is paused meanwhile. */
async function deleteResidential(pool: Pool, residentialId: ResidentialId): Promise<void> {
  const sections = "select id from public.sections where residential_id = $1";
  const subdivisions = `select id from public.subdivisions where section_id in (${sections})`;
  await poolTransact(pool)(async (db) => {
    await db.query("alter table public.audit_entries disable trigger audit_entries_append_only");
    await db.query(`delete from public.audit_entries where subdivision_id in (${subdivisions})`, [residentialId]);
    await db.query("alter table public.audit_entries enable trigger audit_entries_append_only");
    await db.query(`delete from public.units where subdivision_id in (${subdivisions})`, [residentialId]);
    await db.query(`delete from public.subdivisions where section_id in (${sections})`, [residentialId]);
    await db.query("delete from public.sections where residential_id = $1", [residentialId]);
    await db.query("delete from public.residentials where id = $1", [residentialId]);
  });
}

// Two connections and real commits: here the rolled-back transaction of the contract would hide the race.
describe("PostgresCatalog · concurrency (R-12)", () => {
  async function committedSection() {
    const pool = localPool();
    const residentialId = id<ResidentialId>();
    onTestFinished(async () => {
      await deleteResidential(pool, residentialId);
      await pool.end();
    });
    const sectionId = id<SectionId>();
    await insertSection(pool, sectionId, residentialId);
    return { pool, repo: new PostgresCatalog(poolTransact(pool)), sectionId };
  }

  async function countAudit(pool: Pool, subdivisionIds: SubdivisionId[]): Promise<number> {
    const { rows } = await pool.query("select count(*)::int as n from public.audit_entries where subdivision_id = any($1)", [subdivisionIds]);
    return rows[0].n;
  }

  test("two simultaneous subdivisions with the same name: one is saved, the other is a conflict", async () => {
    const { pool, repo, sectionId } = await committedSection();
    const a = subdivisionIn(sectionId);
    const b = subdivisionIn(sectionId);
    const results = await Promise.all([repo.save(a, created(a)), repo.save(b, created(b))]);
    const sorted = results.sort((x, y) => Number(y.ok) - Number(x.ok));
    assert.deepEqual(sorted, [ok(undefined), err({ conflict: true })]);
    assert.equal(await countAudit(pool, [a.id, b.id]), 1);
  });

  test("two simultaneous batches with the same labels in opposite order: one is saved whole, the other names every conflict", async () => {
    const { pool, repo, sectionId } = await committedSection();
    const subdivision = subdivisionIn(sectionId);
    await repo.save(subdivision, created(subdivision));
    const labels = Array.from({ length: 500 }, (_, i) => `A${i}`);
    const reversed = labels.toReversed();

    // A third transaction holds a label in the middle until both batches are waiting, so that they do overlap.
    const blocker = await pool.connect();
    await blocker.query("begin");
    await blocker.query("insert into public.units (subdivision_id, label, normalized_label) values ($1, $2, $2)", [subdivision.id, labels[250]]);
    const { rows: blockerRows } = await blocker.query("select pg_backend_pid() as pid");
    const batches = Promise.all([
      repo.saveBatch(...batchOf(subdivision.id, labels)),
      repo.saveBatch(...batchOf(subdivision.id, reversed)),
    ]);
    batches.catch(() => {}); // it is awaited below; this avoids an unhandled rejection meanwhile
    try {
      await vi.waitFor(async () => {
        const { rows } = await pool.query(
          `select count(*)::int as n from pg_stat_activity
           where wait_event_type = 'Lock' and pid <> $1 and query like 'insert into public.units%'`,
          [blockerRows[0].pid],
        );
        assert.equal(rows[0].n, 2);
      });
    } finally {
      await blocker.query("rollback");
      blocker.release();
    }
    const [first, second] = await batches;

    // Either may win; the loser gets its own labels back, in its own order.
    if (first.ok) assert.deepEqual(second, err({ conflicts: reversed }));
    else assert.deepEqual([first, second], [err({ conflicts: labels }), ok(undefined)]);
    const { rows } = await pool.query("select count(*)::int as n from public.units where subdivision_id = $1", [subdivision.id]);
    assert.equal(rows[0].n, 500);
    assert.equal(await countAudit(pool, [subdivision.id]), 2);
  });
});

describe("PostgresCatalog · infrastructure failures", () => {
  test("a violation that is not a duplicate is thrown, not turned into a conflict", async () => {
    const { transact } = await emptyDatabase();
    const orphan = subdivisionIn(id<SectionId>());
    const repo = new PostgresCatalog(transact);
    await assert.rejects(repo.save(orphan, created(orphan)), { code: "23503" });
    await assert.rejects(repo.saveBatch(...batchOf(orphan.id, ["1"])), { code: "23503" });
  });

  test("a label repeated inside the batch is a caller's bug: thrown, not an empty conflict", async () => {
    const { client, transact } = await emptyDatabase();
    const repo = new PostgresCatalog(transact);
    const sectionId = id<SectionId>();
    await insertSection(client, sectionId, id<ResidentialId>());
    const subdivision = subdivisionIn(sectionId);
    await repo.save(subdivision, created(subdivision));
    await assert.rejects(repo.saveBatch(...batchOf(subdivision.id, ["1", "1"])), { code: "23505" });
  });
});
