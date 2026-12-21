// Verifies specs/hu-02-residentes-guardias.md v0.1: one test per scenario, named after it.
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import type { Actor, ResidentialId, SectionId, SubdivisionId, UnitId, UserId } from "../catalog/types.ts";
import type { Account } from "./types.ts";
import { inviteResident } from "./invite-resident.ts";
import { FakeActivationCodes, FixedClock, InMemoryAccounts, RecordingSender, SequentialAccountIds } from "./in-memory/in-memory-accounts.ts";

/**
 * Fake for the concurrency scenario 38: after raceNext(), the next email lookup sees nothing,
 * as if the other invitation had not committed yet, so the save hits the conflict (§5.5 step 6).
 */
class RacingAccounts extends InMemoryAccounts {
  private hiddenLookups = 0;
  raceNext(): void {
    this.hiddenLookups = 1;
  }
  override async findByEmail(normalizedEmail: string): Promise<Account | null> {
    if (this.hiddenLookups > 0) {
      this.hiddenLookups--;
      return null;
    }
    return super.findByEmail(normalizedEmail);
  }
}

const RESIDENTIAL = "residential-1" as ResidentialId;
const NORTE = "section-norte" as SectionId;
const LOS_ROBLES = "subdivision-los-robles" as SubdivisionId;
const UNIT_14 = "unit-14" as UnitId;

/** §4: the admin has scope over "Norte", where "Los Robles" and its unit 14 are. It is 10:00 on 2026-11-24. */
const admin: Actor = { id: "user-admin" as UserId, role: "admin", scopes: [{ kind: "section", id: NORTE }] };
const NOW = new Date("2026-11-24T10:00:00");

function world<R extends InMemoryAccounts = InMemoryAccounts>(repo: R = new InMemoryAccounts() as R) {
  repo.addUnit({ unitId: UNIT_14, subdivisionId: LOS_ROBLES, sectionId: NORTE, residentialId: RESIDENTIAL });
  const sender = new RecordingSender();
  const codes = new FakeActivationCodes();
  const deps = { repo, codes, sender, ids: new SequentialAccountIds(), clock: new FixedClock(NOW) };
  const invite = (email: string, actor: Actor = admin) => inviteResident({ actor, unitId: UNIT_14, email }, deps);
  return { repo, sender, codes, deps, invite };
}

const EMAIL_TAKEN = { type: "EMAIL_TAKEN", message: "Ese correo electrónico ya tiene una cuenta" };

describe("HU-02 · invitar residentes", () => {
  test("Escenario 1: invitar a un residente", async () => {
    const { repo, sender, codes, deps } = world();

    const result = await inviteResident({ actor: admin, unitId: UNIT_14, email: "ana@correo.mx" }, deps);

    assert.ok(result.ok);
    const account = await repo.findById(result.value.accountId);
    assert.deepEqual(account && { email: account.email, assignment: account.assignment, status: account.status }, {
      email: "ana@correo.mx",
      assignment: { role: "resident", unitId: UNIT_14 },
      status: "invited",
    });
    // "recibe una invitación para activar su cuenta": exactly one email, with a code that matches the stored hash.
    assert.equal(sender.sent.length, 1);
    const [delivery] = sender.sent;
    assert.equal(delivery?.email, "ana@correo.mx");
    assert.ok(delivery && account?.activation && codes.matches(delivery.code, account.activation.codeHash));
  });

  test("Escenario 4: correo ya registrado", async () => {
    const { repo, sender, invite } = world();
    assert.ok((await invite("ana@correo.mx")).ok);
    const auditBefore = repo.auditEntries().length;

    const result = await invite("ana@correo.mx");

    assert.deepEqual(result, { ok: false, error: EMAIL_TAKEN });
    assert.equal(repo.auditEntries().length, auditBefore);
    assert.equal(sender.sent.length, 1, "no code is sent for the rejected invitation");
  });

  test("Escenario 5: correo duplicado por normalización", async () => {
    const { repo, sender, invite } = world();
    const first = await invite("ana@correo.mx");
    assert.ok(first.ok);

    const result = await invite(" Ana@Correo.MX ");

    assert.deepEqual(result, { ok: false, error: EMAIL_TAKEN });
    assert.equal((await repo.findByEmail("ana@correo.mx"))?.id, first.value.accountId);
    assert.equal(sender.sent.length, 1);
  });

  test("Escenario 38: invitación simultánea al mismo correo", async () => {
    const { repo, sender, invite } = world(new RacingAccounts());
    const other: Actor = { ...admin, id: "user-other-admin" as UserId };
    const first = await invite("ana@correo.mx");
    repo.raceNext();

    const second = await invite("ana@correo.mx", other);

    assert.ok(first.ok);
    assert.deepEqual(second, { ok: false, error: EMAIL_TAKEN });
    assert.equal((await repo.findByEmail("ana@correo.mx"))?.id, first.value.accountId);
    assert.equal(repo.auditEntries().length, 1);
    assert.deepEqual(
      sender.sent.map((d) => d.email),
      ["ana@correo.mx"],
      "the loser sends no code",
    );
  });
});
