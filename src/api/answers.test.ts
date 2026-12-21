// specs/api.md, API-05.
import assert from "node:assert/strict";
import { test } from "vitest";
import { statusOf } from "./answers.ts";

test.each([
  ["FORBIDDEN", 403],
  ["SECTION_NOT_FOUND", 404],
  ["SUBDIVISION_NOT_FOUND", 404],
  ["ALREADY_EXISTS", 409],
  ["EMPTY_NAME", 422],
  ["BATCH_REJECTED", 422],
  ["NOT_FOUND_YET", 422],
])("a rejection of type %s has the status %i", (type, status) => {
  assert.equal(statusOf(type), status);
});
