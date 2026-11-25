// Verifies specs/hu-02-residentes-guardias.md v0.1: one test per scenario, named after it.
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import type { Actor, ResidentialId, SectionId, SubdivisionId, UnitId, UserId } from "../catalog/types.ts";
import { inviteResident } from "./invite-resident.ts";
import {
  FakeActivationCodes,
  FixedClock,
  InMemoryAccounts,
  RecordingSender,
  SequentialAccountIds,
} from "./in-memory/in-memory-accounts.ts";

const RESIDENTIAL = "residential-1" as ResidentialId;
const NORTE = "section-norte" as SectionId;
const LOS_ROBLES = "subdivision-los-robles" as SubdivisionId;
const UNIT_14 = "unit-14" as UnitId;

/** §4: the admin has scope over "Norte", where "Los Robles" and its unit 14 are. It is 10:00 on 2026-11-24. */
const admin: Actor = { id: "user-admin" as UserId, role: "admin", scopes: [{ kind: "section", id: NORTE }] };
const NOW = new Date("2026-11-24T10:00:00");

function world() {
  const repo = new InMemoryAccounts();
  repo.addUnit({ unitId: UNIT_14, subdivisionId: LOS_ROBLES, sectionId: NORTE, residentialId: RESIDENTIAL });
  const sender = new RecordingSender();
  const codes = new FakeActivationCodes();
  const deps = { repo, codes, sender, ids: new SequentialAccountIds(), clock: new FixedClock(NOW) };
  return { repo, sender, codes, deps };
}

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
});
