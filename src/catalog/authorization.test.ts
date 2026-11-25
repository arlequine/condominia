// Unit tests for the scope checks (R-14). They only look at scopes: the role is the use case's job.
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { canManageSection, canManageSubdivision } from "./authorization.ts";
import type { Actor, AdminScope, ResidentialId, SectionId, SubdivisionId, UserId } from "./types.ts";

const RESIDENTIAL = "residential-1" as ResidentialId;
const OTHER_RESIDENTIAL = "residential-2" as ResidentialId;
const NORTE = "section-norte" as SectionId;
const SUR = "section-sur" as SectionId;
const LOS_ROBLES = "subdivision-los-robles" as SubdivisionId;
const LAS_PALMAS = "subdivision-las-palmas" as SubdivisionId;

const adminWith = (...scopes: AdminScope[]): Actor => ({ id: "user-admin" as UserId, role: "admin", scopes });

const norte = { sectionId: NORTE, residentialId: RESIDENTIAL };
const losRobles = { subdivisionId: LOS_ROBLES, sectionId: NORTE, residentialId: RESIDENTIAL };

describe("canManageSection", () => {
  test("a residential scope covers its sections", () => {
    assert.equal(canManageSection(adminWith({ kind: "residential", id: RESIDENTIAL }), norte), true);
  });

  test("a residential scope does not cover another residential", () => {
    assert.equal(canManageSection(adminWith({ kind: "residential", id: OTHER_RESIDENTIAL }), norte), false);
  });

  test("a section scope covers only that section", () => {
    assert.equal(canManageSection(adminWith({ kind: "section", id: NORTE }), norte), true);
    assert.equal(canManageSection(adminWith({ kind: "section", id: SUR }), norte), false);
  });

  test("a subdivision scope never covers creating a subdivision in its section", () => {
    assert.equal(canManageSection(adminWith({ kind: "subdivision", id: LOS_ROBLES }), norte), false);
  });

  test("one matching scope is enough", () => {
    const actor = adminWith({ kind: "section", id: SUR }, { kind: "section", id: NORTE });
    assert.equal(canManageSection(actor, norte), true);
  });

  test("no scopes, no access", () => {
    assert.equal(canManageSection(adminWith(), norte), false);
  });
});

describe("canManageSubdivision", () => {
  test("residential, section and subdivision scopes cover the subdivision", () => {
    assert.equal(canManageSubdivision(adminWith({ kind: "residential", id: RESIDENTIAL }), losRobles), true);
    assert.equal(canManageSubdivision(adminWith({ kind: "section", id: NORTE }), losRobles), true);
    assert.equal(canManageSubdivision(adminWith({ kind: "subdivision", id: LOS_ROBLES }), losRobles), true);
  });

  test("scopes over something else do not", () => {
    assert.equal(canManageSubdivision(adminWith({ kind: "residential", id: OTHER_RESIDENTIAL }), losRobles), false);
    assert.equal(canManageSubdivision(adminWith({ kind: "section", id: SUR }), losRobles), false);
    assert.equal(canManageSubdivision(adminWith({ kind: "subdivision", id: LAS_PALMAS }), losRobles), false);
  });

  test("one matching scope is enough", () => {
    const actor = adminWith({ kind: "subdivision", id: LAS_PALMAS }, { kind: "subdivision", id: LOS_ROBLES });
    assert.equal(canManageSubdivision(actor, losRobles), true);
  });
});
