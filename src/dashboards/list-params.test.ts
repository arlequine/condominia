import assert from "node:assert/strict";
import { test } from "vitest";
import { listHref, toListParams } from "./list-params.ts";

test("without parameters, everything from the first page", () => {
  assert.deepEqual(toListParams({}), { q: "", page: 1 });
});

test("Escenario 7: páginas", () => {
  assert.equal(toListParams({ page: "5" }).page, 5);
  for (const page of ["-1", "hola", "0", "1.5", "", "99999999999999999999", "5x", "x5"]) {
    assert.equal(toListParams({ page }).page, 1, page);
  }
});

test("the search is trimmed and limited to 80 characters (C-07)", () => {
  assert.equal(toListParams({ q: "  robles " }).q, "robles");
  assert.equal(toListParams({ q: ` ${"a".repeat(81)}` }).q, "a".repeat(80));
});

test("the limit never cuts a character in half", () => {
  assert.equal(toListParams({ q: "😀".repeat(81) }).q, "😀".repeat(80));
});

test("Postgres does not take NUL in a text", () => {
  assert.equal(toListParams({ q: "a\0b" }).q, "ab");
});

test("a repeated parameter counts once: the first", () => {
  assert.deepEqual(toListParams({ q: ["a", "b"], page: ["2", "3"] }), { q: "a", page: 2 });
  assert.deepEqual(toListParams({ q: [], page: [] }), { q: "", page: 1 });
});

test("links only carry what is not the default", () => {
  assert.equal(listHref("/units", { q: "", page: 1 }), "/units");
  assert.equal(listHref("/units", { q: "", page: 2 }), "/units?page=2");
  assert.equal(listHref("/units", { q: "a&b", page: 1 }), "/units?q=a%26b");
  assert.equal(listHref("/units", { q: "a", page: 3 }), "/units?q=a&page=3");
});
