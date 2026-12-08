import assert from "node:assert/strict";
import { test } from "vitest";
import { canOpen, PAGE_PATHS } from "./pages.ts";
import type { Role } from "../catalog/types.ts";

const pagesOf = (role: Role) => PAGE_PATHS.filter((path) => canOpen(role, path));

test("Escenario 1: cada rol abre sus pantallas", () => {
  assert.deepEqual(pagesOf("admin"), ["/", "/subdivisions", "/units", "/accounts", "/activity"]);
  assert.deepEqual(pagesOf("guard"), ["/", "/subdivisions", "/units"]);
  assert.deepEqual(pagesOf("resident"), ["/"]);
});
