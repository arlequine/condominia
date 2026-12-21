// Verifies specs/hu-01-alta-privada-viviendas.md v0.3.1: one test per scenario, named after it.
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { createSubdivision } from "./create-subdivision.ts";
import { createUnitBatch } from "./create-unit-batch.ts";
import type { CreateUnitBatchError } from "./create-unit-batch.ts";
import { FixedClock, InMemoryCatalog, SequentialIds } from "./in-memory/in-memory-catalog.ts";
import type { Actor, ResidentialId, SectionId, Subdivision, SubdivisionId, UserId } from "./types.ts";

/**
 * Fake for the concurrency scenarios (13 and 44): after raceNext(), the next pre-check sees nothing,
 * as if the other operation had not committed yet, so the save hits the conflict branch (§5.7 step 5).
 */
class RacingCatalog extends InMemoryCatalog {
  private hiddenLookups = 0;
  raceNext(): void {
    this.hiddenLookups = 1;
  }
  override async findExistingNormalizedLabels(id: SubdivisionId, normalized: string[]): Promise<Set<string>> {
    if (this.hiddenLookups > 0) {
      this.hiddenLookups--;
      return new Set();
    }
    return super.findExistingNormalizedLabels(id, normalized);
  }
  override async findByNormalizedName(sectionId: SectionId, normalizedName: string): Promise<Subdivision | null> {
    if (this.hiddenLookups > 0) {
      this.hiddenLookups--;
      return null;
    }
    return super.findByNormalizedName(sectionId, normalizedName);
  }
}

const RESIDENTIAL = "residential-1" as ResidentialId;
const NORTE = "section-norte" as SectionId;
const SUR = "section-sur" as SectionId;

const admin: Actor = { id: "user-admin" as UserId, role: "admin", scopes: [{ kind: "section", id: NORTE }] };
/** An admin whose only scope is a residential other than the one in §4 (scenarios 49 and 50). */
const otherResidentialAdmin: Actor = {
  id: "user-other-residential" as UserId,
  role: "admin",
  scopes: [{ kind: "residential", id: "residential-2" as ResidentialId }],
};

const range = (from: number, to: number): string[] => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));

/** World from §4: the admin has scope over "Norte", where "Los Robles" is. "Sur" is out of scope. */
async function world<R extends InMemoryCatalog = InMemoryCatalog>(repo: R = new InMemoryCatalog() as R) {
  repo.addSection(NORTE, RESIDENTIAL);
  repo.addSection(SUR, RESIDENTIAL);
  const clock = new FixedClock(new Date("2026-11-23T08:00:00"));
  const deps = { repo, ids: new SequentialIds(), clock };

  const subdivision = async (name: string, sectionId: SectionId = NORTE, actor: Actor = admin) => {
    const superAdmin: Actor = { ...actor, scopes: [{ kind: "residential", id: RESIDENTIAL }] };
    const result = await createSubdivision({ actor: superAdmin, sectionId, name }, deps);
    assert.ok(result.ok, "fixture subdivision must be created");
    return result.value;
  };
  const losRobles = await subdivision("Los Robles");
  const addUnits = (labels: string[], target: Subdivision = losRobles, actor: Actor = admin) =>
    createUnitBatch({ actor, subdivisionId: target.id, labels }, deps);

  return { repo, clock, deps, losRobles, subdivision, addUnits };
}

/** The reason codes are part of the contract (§5.4), not only the messages. */
function rejectedReasons(error: CreateUnitBatchError): string[] {
  assert.equal(error.type, "BATCH_REJECTED");
  return error.type === "BATCH_REJECTED" ? error.problems.map((p) => p.reason) : [];
}

function rejectedMessages(error: CreateUnitBatchError): string[] {
  assert.equal(error.type, "BATCH_REJECTED");
  return error.type === "BATCH_REJECTED" ? error.problems.map((p) => p.message) : [];
}

describe("HU-01 · alta de viviendas", () => {
  test("Escenario 1: alta de viviendas", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(range(1, 40));
    assert.ok(result.ok);
    assert.equal(repo.unitsOf(losRobles.id).length, 40);
  });

  test("Escenario 2: vivienda duplicada", async () => {
    const { repo, losRobles, addUnits } = await world();
    await addUnits(["14"]);
    const result = await addUnits(["14"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedReasons(result.error), ["ALREADY_EXISTS"]);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 14 ya existe"]);
    assert.equal(repo.unitsOf(losRobles.id).length, 1);
  });

  test("Escenario 3: lote con un duplicado", async () => {
    const { repo, losRobles, addUnits } = await world();
    await addUnits(["14"]);
    const before = repo.unitsOf(losRobles.id);
    const result = await addUnits(range(10, 20));
    assert.ok(!result.ok);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 14 ya existe"]);
    assert.deepEqual(repo.unitsOf(losRobles.id), before);
  });

  test("Escenario 4: duplicado por normalización", async () => {
    const { addUnits } = await world();
    await addUnits(["14-B"]);
    const result = await addUnits([" 14-b "]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 14-B ya existe"]);
  });

  test("Escenario 5: duplicado dentro del mismo lote", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["7", "8", "7"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedReasons(result.error), ["DUPLICATE_IN_BATCH"]);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 7 está repetida en el lote"]);
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 6: mismo identificador en otra privada", async () => {
    const { repo, subdivision, addUnits } = await world();
    await addUnits(["14"]);
    const lasPalmas = await subdivision("Las Palmas");
    const result = await addUnits(["14"], lasPalmas);
    assert.ok(result.ok);
    assert.deepEqual(
      repo.unitsOf(lasPalmas.id).map((u) => u.label),
      ["14"],
    );
  });

  test("Escenario 8: ceros a la izquierda", async () => {
    const { addUnits } = await world();
    await addUnits(["14"]);
    const result = await addUnits(["014"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 14 ya existe"]);
  });

  test("Escenario 9: privada inexistente", async () => {
    const { repo, deps } = await world();
    const ghost = "subdivision-ghost" as SubdivisionId;
    const result = await createUnitBatch({ actor: admin, subdivisionId: ghost, labels: ["1"] }, deps);
    assert.ok(!result.ok);
    assert.equal(result.error.type, "SUBDIVISION_NOT_FOUND");
    assert.equal("message" in result.error && result.error.message, "La privada no existe");
    assert.equal(repo.unitsOf(ghost).length, 0);
  });

  test("Escenario 10: lote demasiado grande", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(range(1, 501));
    assert.ok(!result.ok);
    assert.deepEqual(result.error, {
      type: "BATCH_TOO_LARGE",
      message: "Un lote admite como máximo 500 viviendas",
      max: 500,
    });
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 11: lote vacío", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits([]);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, { type: "EMPTY_BATCH", message: "Indica al menos una vivienda" });
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 12: identificador vacío", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["1", "  ", "3"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedReasons(result.error), ["EMPTY"]);
    assert.deepEqual(rejectedMessages(result.error), ["Hay una vivienda sin identificador"]);
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 13: alta simultánea", async () => {
    // The second operation's pre-check does not see the first one; the real UNIQUE is tested in S7.
    const { repo, losRobles, addUnits } = await world(new RacingCatalog());
    const other: Actor = { ...admin, id: "user-admin-2" as UserId };
    const first = await addUnits(["14"]);
    repo.raceNext();
    const second = await addUnits(["14"], losRobles, other);
    const results = [first, second];
    assert.equal(repo.unitsOf(losRobles.id).filter((u) => u.normalizedLabel === "14").length, 1);
    const failures = results.filter((r) => !r.ok);
    assert.equal(failures.length, 1);
    const failure = failures[0];
    assert.ok(failure && !failure.ok);
    assert.deepEqual(rejectedReasons(failure.error), ["ALREADY_EXISTS"]);
    assert.deepEqual(rejectedMessages(failure.error), ["La vivienda 14 ya existe"]);
  });

  test("Escenario 14: lote en el límite", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(range(1, 500));
    assert.ok(result.ok);
    assert.equal(repo.unitsOf(losRobles.id).length, 500);
  });

  test("Escenario 15: varios problemas a la vez", async () => {
    const { repo, losRobles, addUnits } = await world();
    await addUnits(["14"]);
    const result = await addUnits(["13", "14", "13", "  "]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedMessages(result.error), [
      "La vivienda 14 ya existe",
      "La vivienda 13 está repetida en el lote",
      "Hay una vivienda sin identificador",
    ]);
    assert.deepEqual(
      repo.unitsOf(losRobles.id).map((u) => u.label),
      ["14"],
    );
  });

  test("Escenario 16: se conserva el texto original", async () => {
    const { repo, losRobles, addUnits } = await world();
    await addUnits(["Casa 7a"]);
    assert.deepEqual(
      repo.unitsOf(losRobles.id).map((u) => u.label),
      ["Casa 7a"],
    );
    const result = await addUnits(["CASA 7A"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda CASA 7A ya existe"]);
  });

  test("Escenario 17: identificador demasiado largo", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["1234567890123456789012"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedReasons(result.error), ["TOO_LONG"]);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 1234567890123456789012 supera los 20 caracteres"]);
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 18: caracteres invisibles", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["1​4"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedReasons(result.error), ["INVALID_CHARACTERS"]);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 14 tiene caracteres no permitidos"]);
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 23: rol sin permiso", async () => {
    const { repo, losRobles, addUnits } = await world();
    const resident: Actor = { id: "user-resident" as UserId, role: "resident", scopes: [] };
    const result = await addUnits(["41"], losRobles, resident);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, {
      type: "FORBIDDEN",
      message: "No tienes permiso para dar de alta privadas ni viviendas",
    });
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 24: privada de otro ámbito", async () => {
    const { repo, subdivision, addUnits } = await world();
    const lasLomas = await subdivision("Las Lomas", SUR);
    const result = await addUnits(["1"], lasLomas);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, { type: "SUBDIVISION_NOT_FOUND", message: "La privada no existe" });
    assert.equal(repo.unitsOf(lasLomas.id).length, 0);
  });

  test("Escenario 26: el ámbito de residencial cubre lo de abajo", async () => {
    const { repo, losRobles, addUnits } = await world();
    const residentialAdmin: Actor = {
      id: "user-residential" as UserId,
      role: "admin",
      scopes: [{ kind: "residential", id: RESIDENTIAL }],
    };
    const result = await addUnits(["41"], losRobles, residentialAdmin);
    assert.ok(result.ok);
    assert.deepEqual(
      repo.unitsOf(losRobles.id).map((u) => u.label),
      ["41"],
    );
  });

  test("Escenario 27: el alta deja rastro", async () => {
    const { repo, clock, losRobles, addUnits } = await world();
    const at = new Date("2026-11-23T10:00:00");
    clock.set(at);
    const before = repo.auditEntries().length;
    await addUnits(["1", "2", "3"]);
    const entries = repo.auditEntries().slice(before);
    assert.equal(entries.length, 1);
    assert.deepEqual(entries[0], {
      id: entries[0]?.id,
      actorId: admin.id,
      occurredAt: at,
      action: "UNIT_BATCH_CREATED",
      subdivisionId: losRobles.id,
      labels: ["1", "2", "3"],
    });
  });

  test("Escenario 28: un rechazo no deja cambios", async () => {
    const { repo, losRobles, addUnits } = await world();
    await addUnits(["14"]);
    const auditBefore = repo.auditEntries().length;
    const result = await addUnits(["13", "14"]);
    assert.ok(!result.ok);
    assert.deepEqual(
      repo.unitsOf(losRobles.id).map((u) => u.label),
      ["14"],
    );
    assert.equal(repo.auditEntries().length, auditBefore);
  });

  test("Escenario 30: cero seguido de espacio", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["0 14"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 0 14 no tiene un formato válido"]);
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 31: empieza por guion", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["0-14", "-15"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedReasons(result.error), ["INVALID_FORMAT", "INVALID_FORMAT"]);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 0-14 no tiene un formato válido", "La vivienda -15 no tiene un formato válido"]);
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 32: símbolo fuera de la lista blanca", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["#14"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 14 tiene caracteres no permitidos"]);
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 33: letra de otro alfabeto", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["А1"]); // Cyrillic capital A, then "1"
    assert.ok(!result.ok);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 1 tiene caracteres no permitidos"]);
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 34: carácter de control", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["1\t4"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 14 tiene caracteres no permitidos"]);
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 35: ningún carácter permitido", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["😀"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedMessages(result.error), ["Hay una vivienda con caracteres no permitidos"]);
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 36: caracteres permitidos", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["Mz 3/Lt 12", "Peñón-2"]);
    assert.ok(result.ok);
    assert.deepEqual(
      repo.unitsOf(losRobles.id).map((u) => u.label),
      ["Mz 3/Lt 12", "Peñón-2"],
    );
  });

  test("Escenario 37: la longitud se mide tras las mayúsculas", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["ß".repeat(11)]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedMessages(result.error), [`La vivienda ${"SS".repeat(11)} supera los 20 caracteres`]);
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 38: un invisible en un identificador largo", async () => {
    const { addUnits } = await world();
    const result = await addUnits(["12345​67890123456789012345"]);
    assert.ok(!result.ok);
    const shown = rejectedMessages(result.error);
    assert.deepEqual(shown, ["La vivienda 1234567890123456789012345 tiene caracteres no permitidos"]);
    assert.ok(!shown.some((message) => message.includes("​")));
  });

  test("Escenario 39: espacios Unicode", async () => {
    const { addUnits } = await world();
    await addUnits(["14 B"]);
    const result = await addUnits(["14 B"]);
    assert.ok(!result.ok);
    assert.deepEqual(rejectedMessages(result.error), ["La vivienda 14 B ya existe"]);
  });

  test("Escenario 41: el identificador se guarda recortado", async () => {
    const { repo, losRobles, addUnits } = await world();
    const before = repo.auditEntries().length;
    const result = await addUnits(["  14-b "]);
    assert.ok(result.ok);
    assert.deepEqual(
      repo.unitsOf(losRobles.id).map((u) => u.label),
      ["14-b"],
    );
    const entry = repo.auditEntries().slice(before)[0];
    assert.ok(entry?.action === "UNIT_BATCH_CREATED");
    assert.deepEqual(entry.labels, ["14-b"]);
  });

  test("Escenario 46: identificador en el límite tras las mayúsculas", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["ß".repeat(10)]);
    assert.ok(result.ok);
    assert.deepEqual(
      repo.unitsOf(losRobles.id).map((u) => u.label),
      ["ßßßßßßßßßß"],
    );
  });
  test("Escenario 49: administración de otra residencial", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["41"], losRobles, otherResidentialAdmin);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, { type: "SUBDIVISION_NOT_FOUND", message: "La privada no existe" });
    assert.equal(repo.unitsOf(losRobles.id).length, 0);
  });

  test("Escenario 51: el ámbito de privada cubre sus viviendas", async () => {
    const { repo, losRobles, addUnits } = await world();
    const subdivisionAdmin: Actor = { ...admin, scopes: [{ kind: "subdivision", id: losRobles.id }] };
    const result = await addUnits(["41"], losRobles, subdivisionAdmin);
    assert.ok(result.ok);
    assert.deepEqual(
      repo.unitsOf(losRobles.id).map((u) => u.label),
      ["41"],
    );
  });

  test("Escenario 52: el ámbito de privada no cubre otra privada", async () => {
    const { repo, losRobles, subdivision, addUnits } = await world();
    const lasPalmas = await subdivision("Las Palmas", NORTE);
    const subdivisionAdmin: Actor = { ...admin, scopes: [{ kind: "subdivision", id: losRobles.id }] };
    const result = await addUnits(["1"], lasPalmas, subdivisionAdmin);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, { type: "SUBDIVISION_NOT_FOUND", message: "La privada no existe" });
    assert.equal(repo.unitsOf(lasPalmas.id).length, 0);
  });

  test("Escenario 53: un segundo lote en una privada con viviendas", async () => {
    const { repo, losRobles, addUnits } = await world();
    assert.ok((await addUnits(range(1, 10))).ok);
    const result = await addUnits(range(11, 20));
    assert.ok(result.ok);
    assert.equal(repo.unitsOf(losRobles.id).length, 20);
  });

  test("Escenario 54: el alta devuelve las viviendas creadas", async () => {
    const { repo, losRobles, addUnits } = await world();
    const result = await addUnits(["1", " 2-b "]);
    assert.ok(result.ok);
    assert.equal(result.value.subdivisionId, losRobles.id);
    assert.deepEqual(
      result.value.units.map((u) => [u.label, u.normalizedLabel]),
      [
        ["1", "1"],
        ["2-b", "2-B"],
      ],
    );
    assert.deepEqual(result.value.units, repo.unitsOf(losRobles.id));
  });
});

describe("HU-01 · alta de privada", () => {
  test("Escenario 7: privada duplicada en la sección", async () => {
    const { deps } = await world();
    const result = await createSubdivision({ actor: admin, sectionId: NORTE, name: " los robles " }, deps);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, {
      type: "ALREADY_EXISTS",
      message: "La privada Los Robles ya existe en esta sección",
    });
  });

  test("Escenario 19: nombre de privada vacío", async () => {
    const { repo, deps } = await world();
    const before = repo.subdivisionsOf(NORTE).length;
    const result = await createSubdivision({ actor: admin, sectionId: NORTE, name: "   " }, deps);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, { type: "EMPTY_NAME", message: "Indica el nombre de la privada" });
    assert.equal(repo.subdivisionsOf(NORTE).length, before);
  });

  test("Escenario 20: nombre de privada demasiado largo", async () => {
    const { repo, deps } = await world();
    const before = repo.subdivisionsOf(NORTE).length;
    const result = await createSubdivision({ actor: admin, sectionId: NORTE, name: "a".repeat(81) }, deps);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, {
      type: "NAME_TOO_LONG",
      message: "El nombre de la privada admite como máximo 80 caracteres",
    });
    assert.equal(repo.subdivisionsOf(NORTE).length, before);
  });

  test("Escenario 21: los acentos distinguen", async () => {
    const { repo, deps } = await world();
    await createSubdivision({ actor: admin, sectionId: NORTE, name: "Los Álamos" }, deps);
    const result = await createSubdivision({ actor: admin, sectionId: NORTE, name: "Los Alamos" }, deps);
    assert.ok(result.ok);
    const names = repo.subdivisionsOf(NORTE).map((s) => s.name);
    assert.ok(names.includes("Los Álamos") && names.includes("Los Alamos"));
  });

  test("Escenario 22: sección inexistente", async () => {
    const { repo, deps } = await world();
    const ghost = "section-ghost" as SectionId;
    const auditBefore = repo.auditEntries().length;
    const result = await createSubdivision({ actor: admin, sectionId: ghost, name: "Nueva" }, deps);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, { type: "SECTION_NOT_FOUND", message: "La sección no existe" });
    assert.equal(repo.subdivisionsOf(ghost).length, 0);
    assert.equal(repo.auditEntries().length, auditBefore);
  });

  test("Escenario 25: sección de otro ámbito", async () => {
    const { repo, deps } = await world();
    const before = repo.subdivisionsOf(SUR).length;
    const result = await createSubdivision({ actor: admin, sectionId: SUR, name: "Nueva" }, deps);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, { type: "SECTION_NOT_FOUND", message: "La sección no existe" });
    assert.equal(repo.subdivisionsOf(SUR).length, before);
  });

  test("Escenario 29: registrar la privada deja rastro", async () => {
    const { repo, clock, deps } = await world();
    const at = new Date("2026-11-23T09:00:00");
    clock.set(at);
    const before = repo.auditEntries().length;
    const result = await createSubdivision({ actor: admin, sectionId: NORTE, name: "Las Palmas" }, deps);
    assert.ok(result.ok);
    const entries = repo.auditEntries().slice(before);
    assert.equal(entries.length, 1);
    assert.deepEqual(entries[0], {
      id: entries[0]?.id,
      actorId: admin.id,
      occurredAt: at,
      action: "SUBDIVISION_CREATED",
      subdivisionId: result.value.id,
      sectionId: NORTE,
      name: "Las Palmas",
    });
  });

  test("Escenario 40: acento descompuesto", async () => {
    const { deps } = await world();
    await createSubdivision({ actor: admin, sectionId: NORTE, name: "Los Álamos" }, deps);
    const result = await createSubdivision({ actor: admin, sectionId: NORTE, name: "Los Álamos" }, deps);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, {
      type: "ALREADY_EXISTS",
      message: "La privada Los Álamos ya existe en esta sección",
    });
  });

  test("Escenario 42: el nombre de la privada se guarda recortado", async () => {
    const { repo, deps } = await world();
    const before = repo.auditEntries().length;
    const result = await createSubdivision({ actor: admin, sectionId: NORTE, name: "  Las Palmas  " }, deps);
    assert.ok(result.ok);
    assert.equal(result.value.name, "Las Palmas");
    assert.ok(repo.subdivisionsOf(NORTE).some((s) => s.name === "Las Palmas"));
    const entry = repo.auditEntries().slice(before)[0];
    assert.ok(entry?.action === "SUBDIVISION_CREATED");
    assert.equal(entry.name, "Las Palmas");
  });

  test("Escenario 43: nombre de privada con caracteres no permitidos", async () => {
    const { repo, deps } = await world();
    const before = repo.subdivisionsOf(NORTE).length;
    const result = await createSubdivision({ actor: admin, sectionId: NORTE, name: "Los Robles #2" }, deps);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, {
      type: "INVALID_NAME",
      message: "El nombre de la privada tiene caracteres no permitidos",
    });
    assert.equal(repo.subdivisionsOf(NORTE).length, before);
  });

  test("Escenario 44: registro simultáneo de la privada", async () => {
    // The second operation's pre-check does not see the first one; the real UNIQUE is tested in S7.
    const { repo, deps } = await world(new RacingCatalog());
    const other: Actor = { ...admin, id: "user-admin-2" as UserId };
    const auditBefore = repo.auditEntries().length;
    const first = await createSubdivision({ actor: admin, sectionId: NORTE, name: "Las Palmas" }, deps);
    repo.raceNext();
    const second = await createSubdivision({ actor: other, sectionId: NORTE, name: "Las Palmas" }, deps);
    assert.ok(first.ok);
    assert.ok(!second.ok);
    assert.deepEqual(second.error, {
      type: "ALREADY_EXISTS",
      message: "La privada Las Palmas ya existe en esta sección",
    });
    assert.equal(repo.subdivisionsOf(NORTE).filter((s) => s.normalizedName === "LAS PALMAS").length, 1);
    assert.equal(repo.auditEntries().length, auditBefore + 1);
  });

  test("Escenario 45: guardia sin permiso para registrar la privada", async () => {
    const { repo, deps } = await world();
    const guard: Actor = { id: "user-guard" as UserId, role: "guard", scopes: [] };
    const before = repo.subdivisionsOf(NORTE).length;
    const result = await createSubdivision({ actor: guard, sectionId: NORTE, name: "Nueva" }, deps);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, {
      type: "FORBIDDEN",
      message: "No tienes permiso para dar de alta privadas ni viviendas",
    });
    assert.equal(repo.subdivisionsOf(NORTE).length, before);
  });

  test("Escenario 47: nombre de privada en el límite", async () => {
    const { repo, deps } = await world();
    const name = "a".repeat(80);
    const result = await createSubdivision({ actor: admin, sectionId: NORTE, name }, deps);
    assert.ok(result.ok);
    assert.ok(repo.subdivisionsOf(NORTE).some((s) => s.name === name));
  });

  test("Escenario 48: la longitud del nombre se mide tras las mayúsculas", async () => {
    const { repo, deps } = await world();
    const before = repo.subdivisionsOf(NORTE).length;
    const result = await createSubdivision({ actor: admin, sectionId: NORTE, name: "ß".repeat(41) }, deps);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, {
      type: "NAME_TOO_LONG",
      message: "El nombre de la privada admite como máximo 80 caracteres",
    });
    assert.equal(repo.subdivisionsOf(NORTE).length, before);
  });
  test("Escenario 50: registrar la privada desde otra residencial", async () => {
    const { repo, deps } = await world();
    const before = repo.subdivisionsOf(NORTE).length;
    const result = await createSubdivision({ actor: otherResidentialAdmin, sectionId: NORTE, name: "Nueva" }, deps);
    assert.ok(!result.ok);
    assert.deepEqual(result.error, { type: "SECTION_NOT_FOUND", message: "La sección no existe" });
    assert.equal(repo.subdivisionsOf(NORTE).length, before);
  });
});
