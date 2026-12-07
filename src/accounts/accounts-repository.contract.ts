// Contract for the account repository (spec §5.4). Written once against the port and run against
// every adapter: the in-memory fake and Postgres.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, test } from "vitest";
import { err, ok } from "../catalog/types.ts";
import type { AuditEntryId, ResidentialId, SectionId, SubdivisionId, UnitId, UserId } from "../catalog/types.ts";
import type { AccountRepository } from "./ports.ts";
import type { Account, AccountAuditEntry, AccountStatus, Assignment, UnitLocation } from "./types.ts";

/** What each adapter provides for the admin who acts: the repository under test, plus setup and inspection outside the port. */
export interface AccountsFixture {
  repo: AccountRepository;
  /** Units and sections come from HU-01 (S-01); each adapter seeds them its own way. */
  addUnit(location: UnitLocation): Promise<void>;
  auditEntries(): Promise<AccountAuditEntry[]>;
}

// UUIDs, because Postgres stores ids as such. The "ghost" ids are not UUIDs on purpose: an id comes from
// outside, and a malformed one is simply not found.
const id = <T extends string>() => randomUUID() as string as T;

const RESIDENTIAL = id<ResidentialId>();
const NORTE = id<SectionId>();
const SUR = id<SectionId>();
const UNIT_14 = id<UnitId>();
const UNIT_15 = id<UnitId>();
const UNIT_3 = id<UnitId>();
const ADMIN = id<UserId>();
const AT = new Date("2026-11-24T10:00:00");

const unit14: UnitLocation = {
  unitId: UNIT_14,
  subdivisionId: id<SubdivisionId>(),
  sectionId: NORTE,
  residentialId: RESIDENTIAL,
};
const unit15: UnitLocation = { ...unit14, unitId: UNIT_15 };
const unit3: UnitLocation = { ...unit14, unitId: UNIT_3, subdivisionId: id<SubdivisionId>(), sectionId: SUR };

const resident = (unitId: UnitId): Assignment => ({ role: "resident", unitId });
const guard = (sectionId: SectionId): Assignment => ({ role: "guard", sectionId });

function accountFor(email: string, assignment: Assignment, status: AccountStatus = "invited"): Account {
  return {
    id: id<UserId>(),
    email,
    assignment,
    status,
    activation: status === "invited" ? { codeHash: "hash(code)", expiresAt: new Date(AT.getTime() + 72 * 3600_000) } : null,
  };
}

const invited = (account: Account): AccountAuditEntry => ({
  id: id<AuditEntryId>(),
  actorId: ADMIN,
  occurredAt: AT,
  action: "ACCOUNT_INVITED",
  accountId: account.id,
  assignment: account.assignment,
});

const deactivated = (account: Account): AccountAuditEntry => ({
  id: id<AuditEntryId>(),
  actorId: ADMIN,
  occurredAt: AT,
  action: "ACCOUNT_DEACTIVATED",
  accountId: account.id,
});

export function describeAccountRepositoryContract(adapter: string, makeFixture: (actor: UserId) => Promise<AccountsFixture>): void {
  async function setUp() {
    const fixture = await makeFixture(ADMIN);
    for (const location of [unit14, unit15, unit3]) await fixture.addUnit(location);
    return fixture;
  }

  /** Saves the accounts through the port and fails the test if any is refused. */
  async function seed(repo: AccountRepository, ...accounts: Account[]) {
    for (const account of accounts) assert.deepEqual(await repo.create(account, invited(account)), ok(undefined));
  }

  describe(`${adapter} · AccountRepository contract`, () => {
    test("findUnit returns null for an unknown unit and the location of a known one", async () => {
      const { repo } = await setUp();
      assert.equal(await repo.findUnit("unit-ghost" as UnitId), null);
      assert.equal(await repo.findUnit(id<UnitId>()), null);
      assert.deepEqual(await repo.findUnit(UNIT_3), unit3);
    });

    test("findSection returns null for an unknown section and the location of a known one", async () => {
      const { repo } = await setUp();
      assert.equal(await repo.findSection("section-ghost" as SectionId), null);
      assert.equal(await repo.findSection(id<SectionId>()), null);
      assert.deepEqual(await repo.findSection(SUR), { sectionId: SUR, residentialId: RESIDENTIAL });
    });

    test("a created account is found by id and by email, with every field", async () => {
      const { repo } = await setUp();
      const ana = accountFor("ana@correo.mx", resident(UNIT_14));
      await seed(repo, ana);
      assert.deepEqual(await repo.findById(ana.id), ana);
      assert.deepEqual(await repo.findByEmail("ana@correo.mx"), ana);
    });

    test("unknown ids and emails are not found", async () => {
      const { repo } = await setUp();
      await seed(repo, accountFor("ana@correo.mx", resident(UNIT_14)));
      assert.equal(await repo.findById("user-ghost" as UserId), null);
      assert.equal(await repo.findById(id<UserId>()), null);
      assert.equal(await repo.findByEmail("nadie@correo.mx"), null);
    });

    test("a successful create stores exactly its audit entry (R-13)", async () => {
      const { repo, auditEntries } = await setUp();
      const before = await auditEntries();
      const ana = accountFor("ana@correo.mx", resident(UNIT_14));
      const audit = invited(ana);
      await repo.create(ana, audit);
      assert.deepEqual(await auditEntries(), [...before, audit]);
    });

    test("an email that already exists is a conflict that saves nothing, audit included (R-06, R-14)", async () => {
      const { repo, auditEntries } = await setUp();
      const ana = accountFor("ana@correo.mx", resident(UNIT_14));
      await seed(repo, ana);
      const before = await auditEntries();
      const again = accountFor("ana@correo.mx", guard(SUR));
      assert.deepEqual(await repo.create(again, invited(again)), err({ conflict: true }));
      assert.equal(await repo.findById(again.id), null);
      assert.deepEqual(await repo.findByEmail("ana@correo.mx"), ana);
      assert.deepEqual(await auditEntries(), before);
    });

    test("countOpenResidents counts invited and active residents of that unit only (R-07)", async () => {
      const { repo } = await setUp();
      await seed(
        repo,
        accountFor("a@correo.mx", resident(UNIT_14), "invited"),
        accountFor("b@correo.mx", resident(UNIT_14), "active"),
        accountFor("c@correo.mx", resident(UNIT_14), "deactivated"),
        accountFor("d@correo.mx", resident(UNIT_15)),
        accountFor("e@correo.mx", guard(NORTE)),
      );
      assert.equal(await repo.countOpenResidents(UNIT_14), 2);
      assert.equal(await repo.countOpenResidents(UNIT_3), 0);
    });

    test("countOpenGuards counts invited and active guards of that section only (R-07)", async () => {
      const { repo } = await setUp();
      await seed(
        repo,
        accountFor("a@correo.mx", guard(NORTE), "invited"),
        accountFor("b@correo.mx", guard(NORTE), "active"),
        accountFor("c@correo.mx", guard(NORTE), "deactivated"),
        accountFor("d@correo.mx", guard(SUR)),
        accountFor("e@correo.mx", resident(UNIT_14)),
      );
      assert.equal(await repo.countOpenGuards(NORTE), 2);
      assert.equal(await repo.countOpenGuards(SUR), 1);
    });

    test("update saves the new state and exactly its audit entry when the status is the expected one", async () => {
      const { repo, auditEntries } = await setUp();
      const ana = accountFor("ana@correo.mx", resident(UNIT_14));
      await seed(repo, ana);
      const before = await auditEntries();
      const changed: Account = { ...ana, status: "deactivated", activation: null };
      const audit = deactivated(ana);
      assert.deepEqual(await repo.update(changed, "invited", audit), ok(undefined));
      assert.deepEqual(await repo.findById(ana.id), changed);
      assert.deepEqual(await auditEntries(), [...before, audit]);
    });

    test("update is stale and saves nothing when the status changed meanwhile (R-14)", async () => {
      const { repo, auditEntries } = await setUp();
      const ana = accountFor("ana@correo.mx", resident(UNIT_14), "active");
      await seed(repo, ana);
      const before = await auditEntries();
      const changed: Account = { ...ana, status: "deactivated" };
      assert.deepEqual(await repo.update(changed, "invited", deactivated(ana)), err({ stale: true }));
      assert.deepEqual(await repo.findById(ana.id), ana);
      assert.deepEqual(await auditEntries(), before);
    });

    test("update of an unknown account is stale and saves nothing", async () => {
      const { repo, auditEntries } = await setUp();
      const ghost = accountFor("ghost@correo.mx", resident(UNIT_14));
      assert.deepEqual(await repo.update(ghost, "invited", deactivated(ghost)), err({ stale: true }));
      assert.equal(await repo.findById(ghost.id), null);
      assert.deepEqual(await auditEntries(), []);
    });
  });
}
