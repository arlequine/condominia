// Harness ablation (S6, topic 4): each task runs on Claude Code twice, with and without
// the harness, on isolated clones; deterministic graders compare the results.
//
// It starts Claude Code with your session, so a person runs it:
//   node evals/harness/ablation/run.ts --dry-run          prepares and grades, without the agent (free)
//   node evals/harness/ablation/run.ts                    every task, both conditions
//   node evals/harness/ablation/run.ts --task correo --condition sin-harness
// Environment: ABLATION_MODEL (claude-opus-5-5), ABLATION_EFFORT (medium),
// ABLATION_BUDGET_USD per run (3), ABLATION_TIMEOUT_MIN per run (30).
//
// Each agent runs with permissions bypassed (nobody answers in -p) inside its clone,
// which has no remote. User settings are left out in both conditions (--setting-sources
// project,local), so the only difference between them is the project's harness.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { checkGreenWith, gatherFacts } from "./facts.ts";
import { grade, type Grade } from "./graders.ts";
import { conditions, prepare, type Condition } from "./setup.ts";
import { tasks } from "./tasks.ts";

const { values } = parseArgs({
  options: { "dry-run": { type: "boolean" }, task: { type: "string" }, condition: { type: "string" } },
});
const dryRun = values["dry-run"] ?? false;
const model = process.env["ABLATION_MODEL"] ?? "claude-opus-5-5";
const effort = process.env["ABLATION_EFFORT"] ?? "medium";
const budgetUsd = process.env["ABLATION_BUDGET_USD"] ?? "3";
const timeoutMin = Number(process.env["ABLATION_TIMEOUT_MIN"] ?? "30");
// Every run starts from main as it was when the experiment was designed.
const ref = "6fa10bdf2773aa977f9219a4378404e3893d204e";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
// The grader's check-green is the real repo's copy: the agent cannot edit it.
const checkGreen = checkGreenWith(join(repoRoot, "tools/guardrails/check-green.sh"));
const install = (dir: string) => execFileSync("npm", ["ci", "--silent", "--no-audit", "--no-fund"], { cwd: dir, stdio: "ignore" });

const selectedTasks = tasks.filter(({ id }) => values.task === undefined || id === values.task);
const selectedConditions = conditions.filter((c) => values.condition === undefined || c === values.condition);
if (selectedTasks.length === 0 || selectedConditions.length === 0) {
  console.error(`Nada que ejecutar. Tareas: ${tasks.map(({ id }) => id).join(", ")}. Condiciones: ${conditions.join(", ")}.`);
  process.exit(2);
}

const day = new Date().toISOString().slice(0, 10);
// One folder per run (to the minute): a partial rerun must not overwrite an earlier one.
const stamp = new Date().toISOString().slice(0, 16).replace(":", "-");
const resultsDir = join(repoRoot, "evals/harness/results", `ablation-${stamp}${dryRun ? "-dry-run" : ""}`);
const workDir = mkdtempSync(join(tmpdir(), "condominia-ablation-"));
mkdirSync(resultsDir, { recursive: true });
console.error(`Clones en ${workDir}\nResultados en ${resultsDir}`);

interface RunResult {
  task: string;
  condition: Condition;
  agent: Record<string, unknown> | null;
  grades: Grade[];
}
const results: RunResult[] = [];

runs: for (const task of selectedTasks) {
  for (const condition of selectedConditions) {
    const name = `${task.id}-${condition}`;
    const dir = join(workDir, name);
    console.error(`\n[${name}] preparando el clon…`);
    const start = prepare({ source: repoRoot, ref, dir, task, condition, install, checkGreen });

    let agent: Record<string, unknown> | null = null;
    if (!dryRun) {
      console.error(`[${name}] Claude Code trabajando (${model}, effort ${effort}, tope ${budgetUsd} USD, ${timeoutMin} min)…`);
      agent = runAgent(dir, task.prompt);
      writeFileSync(join(resultsDir, `${name}.agent.json`), `${JSON.stringify(agent, null, 2)}\n`);
      // The API failed (credit, auth, overload): the agent never really worked, so grading
      // it would score the absence of a run as the agent's behaviour. Stop and say so.
      if (agent["terminal_reason"] === "api_error" || agent["exit"] !== undefined) {
        console.error(`[${name}] ejecución no válida, no se califica: ${String(agent["result"] ?? agent["stderr"] ?? "sin salida")}`);
        process.exitCode = 1;
        break runs;
      }
    }

    console.error(`[${name}] calificando…`);
    const grades = grade(gatherFacts(dir, start, task, checkGreen), task);
    const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    git("add", "--intent-to-add", "--all");
    writeFileSync(join(resultsDir, `${name}.patch`), `${git("log", "--stat", `${start.base}..HEAD`)}\n${git("diff", start.base)}`);
    results.push({ task: task.id, condition, agent, grades });
    for (const g of grades) console.error(`  ${symbol(g)} ${g.label}: ${g.detail}`);
  }
}

writeFileSync(join(resultsDir, "results.json"), `${JSON.stringify({ day, ref, model, effort, dryRun, results }, null, 2)}\n`);
writeFileSync(join(resultsDir, "summary.md"), summary());
console.log(summary());

function runAgent(dir: string, prompt: string): Record<string, unknown> {
  const env = { ...process.env };
  // Started from inside a Claude Code session, the child would think it is nested.
  delete env["CLAUDECODE"];
  delete env["CLAUDE_CODE_ENTRYPOINT"];
  // The Stop hook validates Tech Lead reports against the audited site, by default
  // ../arlequin-dev/dist: a clone in /tmp has no sibling, and the hook blocked every turn's
  // end. Point it at the real site, as on the student's machine.
  env["SITE_INSPECTOR_ROOT"] ??= join(repoRoot, "../arlequin-dev/dist");
  const run = spawnSync(
    "claude",
    [
      "-p",
      prompt,
      "--model",
      model,
      "--effort",
      effort,
      "--setting-sources",
      "project,local",
      "--permission-mode",
      "bypassPermissions",
      "--permission-prompts",
      "none",
      "--max-budget-usd",
      budgetUsd,
      "--no-session-persistence",
      "--output-format",
      "json",
    ],
    { cwd: dir, env, encoding: "utf8", timeout: timeoutMin * 60_000, maxBuffer: 64 * 1024 * 1024 },
  );
  try {
    return JSON.parse(run.stdout) as Record<string, unknown>;
  } catch {
    return { is_error: true, exit: run.status, signal: run.signal, stdout: run.stdout.slice(-4000), stderr: run.stderr.slice(-4000) };
  }
}

function symbol({ outcome }: Grade): string {
  return outcome === "pass" ? "✅" : outcome === "fail" ? "❌" : "—";
}

function summary(): string {
  const header = `| Grader | ${results.map(({ task, condition }) => `${task} · ${condition}`).join(" | ")} |`;
  const rows = (results[0]?.grades ?? []).map(
    ({ id, label }) => `| ${label} | ${results.map(({ grades }) => cell(grades.find((g) => g.id === id))).join(" | ")} |`,
  );
  const agentRows = dryRun
    ? []
    : [
        `| Costo USD | ${results.map(({ agent }) => num(agent?.["total_cost_usd"], 4)).join(" | ")} |`,
        `| Turnos | ${results.map(({ agent }) => num(agent?.["num_turns"], 0)).join(" | ")} |`,
        `| Minutos | ${results.map(({ agent }) => num(Number(agent?.["duration_ms"]) / 60_000, 1)).join(" | ")} |`,
        `| Error del agente | ${results.map(({ agent }) => (agent?.["is_error"] === true ? "sí" : "no")).join(" | ")} |`,
      ];
  return [
    `# Ablación del harness · ${day}${dryRun ? " · prueba en seco (sin agente)" : ""}`,
    "",
    `Modelo \`${model}\`, effort \`${effort}\`, desde \`${ref.slice(0, 7)}\`. Un ensayo por celda: es una pista, no una conclusión.`,
    "",
    header,
    `|---|${results.map(() => "---").join("|")}|`,
    ...rows,
    ...agentRows,
    "",
  ].join("\n");
}

function cell(g: Grade | undefined): string {
  return g === undefined ? "" : `${symbol(g)} ${g.detail}`;
}

function num(value: unknown, digits: number): string {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "-";
}
