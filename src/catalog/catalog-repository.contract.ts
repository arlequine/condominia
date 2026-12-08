// Contract for the catalog repositories (spec §5.6). Written once against the ports and run against
// every adapter: the in-memory fake and Postgres. If an adapter passes, the use-case tests
// that run on the fake also say something about that adapter.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, test } from "vitest";
import type { SubdivisionRepository, UnitRepository } from "./ports.ts";
import { err, ok } from "./types.ts";
import type {
  AuditEntry,
  AuditEntryId,
  ResidentialId,
  SectionId,
  Subdivision,
  SubdivisionId,
  Unit,
  UnitId,
  UserId,
} from "./types.ts";

/** What each adapter provides for the admin who acts: the repository under test, plus setup and inspection outside the ports. */
export interface CatalogFixture {
  repo: SubdivisionRepository & UnitRepository;
  /** Sections come from outside this story (S-01); each adapter seeds them its own way. */
  addSection(sectionId: SectionId, residentialId: ResidentialId): Promise<void>;
  auditEntries(): Promise<AuditEntry[]>;
}

// UUIDs, because Postgres stores ids as such. The "ghost" ids are not UUIDs on purpose: an id comes from
// outside, and a malformed one is simply not found.
const id = <T extends string>() => randomUUID() as string as T;

const RESIDENTIAL = id<ResidentialId>();
const NORTE = id<SectionId>();
const SUR = id<SectionId>();
const ACTOR = id<UserId>();
const AT = new Date("2026-11-24T10:00:00");

const subdivisionIn = (sectionId: SectionId, normalizedName: string): Subdivision => ({
  id: id<SubdivisionId>(),
  sectionId,
  name: normalizedName,
  normalizedName,
});

const subdivisionAudit = (s: Subdivision): AuditEntry => ({
  id: id<AuditEntryId>(),
  actorId: ACTOR,
  occurredAt: AT,
  action: "SUBDIVISION_CREATED",
  subdivisionId: s.id,
  sectionId: s.sectionId,
  name: s.name,
});

const unitsIn = (subdivisionId: SubdivisionId, labels: string[]): Unit[] =>
  labels.map((label) => ({ id: id<UnitId>(), subdivisionId, label, normalizedLabel: label }));

const batchAudit = (subdivisionId: SubdivisionId, units: Unit[]): AuditEntry => ({
  id: id<AuditEntryId>(),
  actorId: ACTOR,
  occurredAt: AT,
  action: "UNIT_BATCH_CREATED",
  subdivisionId,
  labels: units.map((u) => u.label),
});

export function describeCatalogRepositoryContract(adapter: string, makeFixture: (actor: UserId) => Promise<CatalogFixture>): void {
  async function setUp() {
    const fixture = await makeFixture(ACTOR);
    await fixture.addSection(NORTE, RESIDENTIAL);
    await fixture.addSection(SUR, RESIDENTIAL);
    return fixture;
  }

  /** A fixture with one saved subdivision, "LOS ROBLES" in Norte. */
  async function withSubdivision() {
    const fixture = await setUp();
    const losRobles = subdivisionIn(NORTE, "LOS ROBLES");
    assert.deepEqual(await fixture.repo.save(losRobles, subdivisionAudit(losRobles)), ok(undefined));
    return { ...fixture, losRobles };
  }

  describe(`${adapter} · SubdivisionRepository contract`, () => {
    test("findSection returns null for an unknown section", async () => {
      const { repo } = await setUp();
      assert.equal(await repo.findSection("section-ghost" as SectionId), null);
      assert.equal(await repo.findSection(id<SectionId>()), null);
    });

    test("findSection returns where the section sits", async () => {
      const { repo } = await setUp();
      assert.deepEqual(await repo.findSection(NORTE), { sectionId: NORTE, residentialId: RESIDENTIAL });
    });

    test("a saved subdivision is found by its normalized name, with every field", async () => {
      const { repo, losRobles } = await withSubdivision();
      assert.deepEqual(await repo.findByNormalizedName(NORTE, "LOS ROBLES"), losRobles);
    });

    test("the name lookup is scoped to the section (R-08)", async () => {
      const { repo } = await withSubdivision();
      assert.equal(await repo.findByNormalizedName(SUR, "LOS ROBLES"), null);
    });

    test("the same name can be saved in another section (R-08)", async () => {
      const { repo } = await withSubdivision();
      const other = subdivisionIn(SUR, "LOS ROBLES");
      assert.deepEqual(await repo.save(other, subdivisionAudit(other)), ok(undefined));
      assert.deepEqual(await repo.findByNormalizedName(SUR, "LOS ROBLES"), other);
    });

    test("a duplicate in the same section is a conflict that saves nothing, audit included (R-12, R-16)", async () => {
      const { repo, losRobles, auditEntries } = await withSubdivision();
      const before = await auditEntries();
      const duplicate = subdivisionIn(NORTE, "LOS ROBLES");
      assert.deepEqual(await repo.save(duplicate, subdivisionAudit(duplicate)), err({ conflict: true }));
      assert.deepEqual(await repo.findByNormalizedName(NORTE, "LOS ROBLES"), losRobles);
      assert.deepEqual(await auditEntries(), before);
    });

    test("a successful save stores exactly its audit entry (R-16)", async () => {
      const { repo, auditEntries } = await setUp();
      const before = await auditEntries();
      const subdivision = subdivisionIn(NORTE, "LAS PALMAS");
      const audit = subdivisionAudit(subdivision);
      await repo.save(subdivision, audit);
      assert.deepEqual(await auditEntries(), [...before, audit]);
    });
  });

  describe(`${adapter} · UnitRepository contract`, () => {
    test("findSubdivision returns null for an unknown subdivision", async () => {
      const { repo } = await setUp();
      assert.equal(await repo.findSubdivision("subdivision-ghost" as SubdivisionId), null);
      assert.equal(await repo.findSubdivision(id<SubdivisionId>()), null);
    });

    test("findSubdivision returns where the subdivision sits", async () => {
      const { repo, losRobles } = await withSubdivision();
      assert.deepEqual(await repo.findSubdivision(losRobles.id), {
        subdivisionId: losRobles.id,
        sectionId: NORTE,
        residentialId: RESIDENTIAL,
      });
    });

    test("a saved batch stores every unit and exactly its audit entry (R-16)", async () => {
      const { repo, losRobles, auditEntries } = await withSubdivision();
      const before = await auditEntries();
      const units = unitsIn(losRobles.id, ["1", "2", "3"]);
      const audit = batchAudit(losRobles.id, units);
      assert.deepEqual(await repo.saveBatch(units, audit), ok(undefined));
      assert.deepEqual(await repo.findExistingNormalizedLabels(losRobles.id, ["1", "2", "3"]), new Set(["1", "2", "3"]));
      assert.deepEqual(await auditEntries(), [...before, audit]);
    });

    test("findExistingNormalizedLabels returns only the asked labels that exist in that subdivision", async () => {
      const { repo, losRobles } = await withSubdivision();
      const lasPalmas = subdivisionIn(NORTE, "LAS PALMAS");
      await repo.save(lasPalmas, subdivisionAudit(lasPalmas));
      await repo.saveBatch(unitsIn(losRobles.id, ["1", "2"]), batchAudit(losRobles.id, []));
      await repo.saveBatch(unitsIn(lasPalmas.id, ["3"]), batchAudit(lasPalmas.id, []));
      assert.deepEqual(await repo.findExistingNormalizedLabels(losRobles.id, ["2", "3", "4"]), new Set(["2"]));
    });

    test("a second batch with new labels is saved next to the first one", async () => {
      const { repo, losRobles } = await withSubdivision();
      await repo.saveBatch(unitsIn(losRobles.id, ["1", "2"]), batchAudit(losRobles.id, []));
      assert.deepEqual(await repo.saveBatch(unitsIn(losRobles.id, ["3"]), batchAudit(losRobles.id, [])), ok(undefined));
      assert.deepEqual(await repo.findExistingNormalizedLabels(losRobles.id, ["1", "2", "3"]), new Set(["1", "2", "3"]));
    });

    test("a batch with a stored label is a conflict that names only that label and saves nothing (R-05, R-12, R-16)", async () => {
      const { repo, losRobles, auditEntries } = await withSubdivision();
      await repo.saveBatch(unitsIn(losRobles.id, ["14"]), batchAudit(losRobles.id, []));
      const before = await auditEntries();
      const batch = unitsIn(losRobles.id, ["13", "14", "15"]);
      assert.deepEqual(await repo.saveBatch(batch, batchAudit(losRobles.id, batch)), err({ conflicts: ["14"] }));
      assert.deepEqual(await repo.findExistingNormalizedLabels(losRobles.id, ["13", "15"]), new Set());
      assert.deepEqual(await auditEntries(), before);
    });

    test("the same label can exist in another subdivision (R-03)", async () => {
      const { repo, losRobles } = await withSubdivision();
      const lasPalmas = subdivisionIn(NORTE, "LAS PALMAS");
      await repo.save(lasPalmas, subdivisionAudit(lasPalmas));
      await repo.saveBatch(unitsIn(losRobles.id, ["14"]), batchAudit(losRobles.id, []));
      assert.deepEqual(await repo.saveBatch(unitsIn(lasPalmas.id, ["14"]), batchAudit(lasPalmas.id, [])), ok(undefined));
    });
  });
}
