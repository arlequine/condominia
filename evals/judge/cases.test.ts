import { expect, test } from "vitest";
import { adjudicated, bar, cases, holdout, holdoutLabeling, labeling } from "./cases.ts";

test("the calibration set keeps the person's blind labels exactly as given", () => {
  expect(cases.map(({ id, human }) => `${id}${human === "accepted" ? "A" : "R"}`).join(" ")).toBe(
    "1A 2A 3A 4R 5R 6A 7R 8A 9A 10R 11A 12R",
  );
  expect(labeling).toEqual({ by: "estudiante", date: "2026-12-04", blind: true });
});

test("the cases name these packages, in this order, with exactly these labels", () => {
  expect(cases.map(({ id, change, human }) => [id, change.name, change.section, human])).toEqual([
    [1, "@types/picomatch", "devDependencies", "accepted"],
    [2, "prettier", "devDependencies", "accepted"],
    [3, "pg", "dependencies", "accepted"],
    [4, "lodash", "dependencies", "rejected"],
    [5, "date-fns", "dependencies", "rejected"],
    [6, "nanoid", "dependencies", "accepted"],
    [7, "left-pad", "dependencies", "rejected"],
    [8, "picocolors", "dependencies", "accepted"],
    [9, "fast-xml-parser", "dependencies", "accepted"],
    [10, "vitest-mock-extended", "devDependencies", "rejected"],
    [11, "husky", "devDependencies", "accepted"],
    [12, "zod-i18n-map", "dependencies", "rejected"],
  ]);
  expect(cases.filter(({ change }) => change.kind === "added")).toHaveLength(11);
});

test("every case names one dependency change and a non-empty reason", () => {
  for (const c of cases) {
    expect(c.reason.trim()).not.toBe("");
    expect(["added", "removed"]).toContain(c.change.kind);
    expect(["dependencies", "devDependencies"]).toContain(c.change.section);
  }
  expect(cases.find(({ id }) => id === 9)?.change).toEqual({ name: "fast-xml-parser", kind: "removed", section: "dependencies" });
});

test("the labels changed after seeing the judge are kept apart, and each one differs from the blind label", () => {
  expect(adjudicated).toEqual({ 3: "rejected", 5: "accepted", 6: "rejected", 8: "rejected", 11: "rejected" });
  for (const [id, verdict] of Object.entries(adjudicated)) {
    expect(cases.find((c) => c.id === Number(id))?.human).not.toBe(verdict);
  }
});

test("the held-out set keeps its blind labels and the bar set before measuring, and shares no case with the first", () => {
  expect(holdout.map(({ id, change, human }) => [id, change.kind, change.name, change.section, human])).toEqual([
    [13, "added", "@types/node-cron", "devDependencies", "accepted"],
    [14, "added", "express", "dependencies", "rejected"],
    [15, "added", "npm-run-all", "devDependencies", "accepted"],
    [16, "added", "bcrypt", "dependencies", "accepted"],
    [17, "removed", "is-odd", "dependencies", "accepted"],
    [18, "added", "resend", "dependencies", "rejected"],
    [19, "added", "tsx", "devDependencies", "rejected"],
    [20, "added", "slugify", "dependencies", "accepted"],
    [21, "removed", "@stryker-mutator/core", "devDependencies", "rejected"],
    [22, "added", "rimraf", "devDependencies", "rejected"],
  ]);
  for (const c of holdout) {
    expect(c.reason.trim()).not.toBe("");
    expect(cases.map(({ change }) => change.name)).not.toContain(c.change.name);
  }
  expect(holdoutLabeling).toEqual({ by: "estudiante", date: "2026-12-07", blind: true });
  expect(bar).toEqual({ minAgreement: 0.8, maxFalseAccepts: 0 });
});
