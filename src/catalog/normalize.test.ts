// Unit tests for normalization (R-02) and the visible text of a rejected label (§5.5).
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { normalizeLabel, normalizeName, visibleText } from "./normalize.ts";

describe("normalizeLabel (R-02)", () => {
  test("collapses any run of inner spaces to one", () => {
    assert.equal(normalizeLabel("14  b"), "14 B");
    assert.equal(normalizeLabel("14   b"), "14 B");
  });

  test("trims every space at both ends", () => {
    assert.equal(normalizeLabel("   14   "), "14");
  });

  test("drops every leading zero", () => {
    assert.equal(normalizeLabel("007"), "7");
  });

  test("a label of only zeros becomes 0", () => {
    assert.equal(normalizeLabel("000"), "0");
  });
});

describe("normalizeName (R-08)", () => {
  test("keeps leading zeros", () => {
    assert.equal(normalizeName("007 Robles"), "007 ROBLES");
  });
});

describe("visibleText (§5.5)", () => {
  test("keeps Latin letters, digits, spaces, hyphens and slashes; drops the rest", () => {
    assert.equal(visibleText("14-B/Ñ 2😀​"), "14-B/Ñ 2");
  });
});
