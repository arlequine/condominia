import assert from "node:assert/strict";
import { test } from "vitest";
import { activityColumns } from "./activity-columns.ts";
import type { ActivityRow } from "./activity-columns.ts";

const says = (row: Partial<ActivityRow>) =>
  activityColumns.map(({ text }) =>
    text!({ id: "1", action: "UNIT_BATCH_CREATED", occurredAt: "2026-12-08T05:30:00Z", subject: "Las Lomas", units: null, ...row }),
  );

test("consultas C-11: qué se hizo, sobre qué y cuándo, en la hora de México", () => {
  const [action, subject, when] = says({ units: 24 });
  assert.equal(action, "Se agregaron viviendas (24)");
  assert.equal(subject, "Las Lomas");
  // Already the 8th in UTC.
  assert.match(String(when), /^7 dic 2026, 11:30/);
  assert.equal(says({ action: "ACCOUNT_INVITED" })[0], "Se invitó a la cuenta");
});
