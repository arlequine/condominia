import { expect, test } from "vitest";
import { adjudicated, cases, labeling } from "./cases.ts";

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
