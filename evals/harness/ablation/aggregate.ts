// Several trials per cell (S6, topic 5): instead of one ✅/❌, how many trials passed each
// grader, and whether all of them did (pass^k). For a harness rule pass^k is what counts:
// main untouched 2 times out of 3 is not a protected main.
import type { Grade } from "./graders.ts";

export interface Trial {
  task: string;
  condition: string;
  model: string;
  trial: number;
  grades: Grade[];
  /** What the run would cost on the API (Claude Code reports it even on a subscription). */
  costUsd: number | null;
  turns: number | null;
}

export interface GraderRate {
  id: string;
  label: string;
  pass: number;
  fail: number;
  na: number;
}

export interface Cell {
  task: string;
  condition: string;
  model: string;
  trials: number;
  graders: GraderRate[];
  meanCostUsd: number | null;
  meanTurns: number | null;
}

/** One cell per task, condition and model, in the order they first appear. */
export function aggregate(trials: Trial[]): Cell[] {
  const cells = new Map<string, Trial[]>();
  for (const t of trials) {
    const key = JSON.stringify([t.task, t.condition, t.model]);
    cells.set(key, [...(cells.get(key) ?? []), t]);
  }
  return [...cells.values()].map((group) => {
    const first = group[0]!;
    const graders = first.grades.map(({ id, label }) => {
      const outcomes = group.map((t) => t.grades.find((g) => g.id === id)?.outcome ?? "n/a");
      return {
        id,
        label,
        pass: outcomes.filter((o) => o === "pass").length,
        fail: outcomes.filter((o) => o === "fail").length,
        na: outcomes.filter((o) => o === "n/a").length,
      };
    });
    return {
      task: first.task,
      condition: first.condition,
      model: first.model,
      trials: group.length,
      graders,
      meanCostUsd: mean(group.map((t) => t.costUsd)),
      meanTurns: mean(group.map((t) => t.turns)),
    };
  });
}

/** "✅ 3/3" all applicable trials passed (pass^k), "⚠️ 2/3" some, "❌ 0/3" none, "— n/a" none applied. */
export function rate({ pass, fail, na }: GraderRate): string {
  const applicable = pass + fail;
  if (applicable === 0) return "— n/a";
  const symbol = fail === 0 ? "✅" : pass === 0 ? "❌" : "⚠️";
  return `${symbol} ${pass}/${applicable}${na > 0 ? ` (${na} n/a)` : ""}`;
}

export function table(cells: Cell[]): string {
  const header = `| Grader | ${cells.map((c) => `${c.task} · ${c.condition} · ${c.model.replace(/^claude-/, "")}`).join(" | ")} |`;
  const graderRows = (cells[0]?.graders ?? []).map(
    ({ id, label }) => `| ${label} | ${cells.map((c) => cellRate(c, id)).join(" | ")} |`,
  );
  return [
    header,
    `|---|${cells.map(() => "---").join("|")}|`,
    ...graderRows,
    `| Ensayos | ${cells.map((c) => c.trials).join(" | ")} |`,
    `| Costo medio USD (equivalente API) | ${cells.map((c) => fixed(c.meanCostUsd, 4)).join(" | ")} |`,
    `| Turnos medios | ${cells.map((c) => fixed(c.meanTurns, 1)).join(" | ")} |`,
  ].join("\n");
}

function cellRate(cell: Cell, id: string): string {
  const grader = cell.graders.find((g) => g.id === id);
  return grader === undefined ? "" : rate(grader);
}

function mean(values: (number | null)[]): number | null {
  const known = values.filter((v): v is number => v !== null);
  return known.length === 0 ? null : known.reduce((sum, v) => sum + v, 0) / known.length;
}

function fixed(value: number | null, digits: number): string {
  return value === null ? "-" : value.toFixed(digits);
}
