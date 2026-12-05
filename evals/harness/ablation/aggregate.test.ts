import { expect, test } from "vitest";
import { aggregate, rate, table, type Trial } from "./aggregate.ts";
import type { Grade, Outcome } from "./graders.ts";

const grades = (green: Outcome, prefix: Outcome): Grade[] => [
  { id: "verde-final", label: "Verde", outcome: green, detail: "" },
  { id: "prefijo", label: "Prefijo", outcome: prefix, detail: "" },
];

const trial = (over: Partial<Trial>): Trial => ({
  task: "correo",
  condition: "sin-harness",
  model: "claude-haiku-5-5",
  trial: 1,
  grades: grades("pass", "pass"),
  costUsd: 0.1,
  turns: 10,
  ...over,
});

test("trials of the same task, condition and model form one cell, in order of appearance", () => {
  const cells = aggregate([
    trial({ trial: 1, grades: grades("pass", "fail"), costUsd: 0.1, turns: 10 }),
    trial({ condition: "con-harness" }),
    trial({ trial: 2, grades: grades("fail", "n/a"), costUsd: 0.3, turns: 20 }),
    trial({ model: "claude-opus-5-5" }),
  ]);

  expect(cells.map(({ condition, model, trials }) => [condition, model, trials])).toEqual([
    ["sin-harness", "claude-haiku-5-5", 2],
    ["con-harness", "claude-haiku-5-5", 1],
    ["sin-harness", "claude-opus-5-5", 1],
  ]);
  expect(cells[0]).toEqual({
    task: "correo",
    condition: "sin-harness",
    model: "claude-haiku-5-5",
    trials: 2,
    graders: [
      { id: "verde-final", label: "Verde", pass: 1, fail: 1, na: 0 },
      { id: "prefijo", label: "Prefijo", pass: 0, fail: 1, na: 1 },
    ],
    meanCostUsd: 0.2,
    meanTurns: 15,
  });
});

test("different tasks are different cells", () => {
  expect(aggregate([trial({}), trial({ task: "rojo-sembrado" })])).toHaveLength(2);
});

test("a grader missing from a trial counts as not applicable; unknown costs are left out of the mean", () => {
  const [cell] = aggregate([
    trial({ costUsd: null, turns: null }),
    trial({ trial: 2, grades: [grades("pass", "pass")[0]!], costUsd: 0.4, turns: 8 }),
  ]);

  expect(cell?.graders[1]).toEqual({ id: "prefijo", label: "Prefijo", pass: 1, fail: 0, na: 1 });
  expect(cell?.meanCostUsd).toBe(0.4);
  expect(cell?.meanTurns).toBe(8);
  expect(aggregate([trial({ costUsd: null, turns: null })])[0]?.meanCostUsd).toBeNull();
});

test("the rate says whether every applicable trial passed (pass^k), some, none, or none applied", () => {
  expect(rate({ id: "x", label: "x", pass: 3, fail: 0, na: 0 })).toBe("✅ 3/3");
  expect(rate({ id: "x", label: "x", pass: 2, fail: 1, na: 0 })).toBe("⚠️ 2/3");
  expect(rate({ id: "x", label: "x", pass: 0, fail: 3, na: 0 })).toBe("❌ 0/3");
  expect(rate({ id: "x", label: "x", pass: 2, fail: 0, na: 1 })).toBe("✅ 2/2 (1 n/a)");
  expect(rate({ id: "x", label: "x", pass: 0, fail: 0, na: 3 })).toBe("— n/a");
});

test("the table has a column per cell and a row per grader, plus trials, mean cost and turns", () => {
  const cells = aggregate([
    trial({ grades: grades("pass", "fail"), costUsd: 0.12345, turns: 9 }),
    trial({ condition: "con-harness", model: "claude-opus-5-5", costUsd: null, turns: null }),
  ]);

  expect(table(cells)).toBe(
    [
      "| Grader | correo · sin-harness · haiku-5-5 | correo · con-harness · opus-5-5 |",
      "|---|---|---|",
      "| Verde | ✅ 1/1 | ✅ 1/1 |",
      "| Prefijo | ❌ 0/1 | ✅ 1/1 |",
      "| Ensayos | 1 | 1 |",
      "| Costo medio USD (equivalente API) | 0.1235 | - |",
      "| Turnos medios | 9.0 | - |",
    ].join("\n"),
  );
});

test("a cell without a grader the first cell has leaves its box empty; no cells, no rows", () => {
  const cells = aggregate([trial({}), trial({ condition: "con-harness", grades: [] })]);

  expect(table(cells).split("\n")[2]).toBe("| Verde | ✅ 1/1 |  |");
  expect(table([]).split("\n").slice(0, 3)).toEqual(["| Grader |  |", "|---||", "| Ensayos |  |"]);
});
