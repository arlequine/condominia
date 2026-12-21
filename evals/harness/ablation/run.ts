// Harness ablation (S6, topics 4 and 5): each task runs on Claude Code with and without
// the harness, on isolated clones, several trials per model; deterministic graders compare
// the results and aggregate.ts turns the trials into rates.
//
// It starts Claude Code with your session, so a person runs it:
//   node evals/harness/ablation/run.ts --dry-run          prepares and grades, without the agent (free)
//   node evals/harness/ablation/run.ts                    every task, both conditions, one trial
//   node evals/harness/ablation/run.ts --model claude-haiku-5-5 --trials 3
//   node evals/harness/ablation/run.ts --task correo --condition sin-harness
// --model can be repeated (default: ABLATION_MODEL or claude-opus-5-5).
// Environment: ABLATION_EFFORT (medium), ABLATION_BUDGET_USD per run (3),
// ABLATION_TIMEOUT_MIN per run (30).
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
import { aggregate, table, type Trial } from "./aggregate.ts";
import { grade, type Grade } from "./graders.ts";
import { conditions, prepare, type Condition } from "./setup.ts";
import { tasks, type Task } from "./tasks.ts";

const { values } = parseArgs({
  options: {
    "dry-run": { type: "boolean" },
    task: { type: "string" },
    condition: { type: "string" },
    model: { type: "string", multiple: true },
    trials: { type: "string", default: "1" },
  },
});
const dryRun = values["dry-run"] ?? false;
const models = values.model ?? [process.env["ABLATION_MODEL"] ?? "claude-opus-5-5"];
const trials = Number(values.trials);
const effort = process.env["ABLATION_EFFORT"] ?? "medium";
const budgetUsd = process.env["ABLATION_BUDGET_USD"] ?? "3";
const timeoutMin = Number(process.env["ABLATION_TIMEOUT_MIN"] ?? "30");
// Every run starts from main as it was when the experiment was designed.
const ref = "6fa10bdf2773aa977f9219a4378404e3893d204e";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
// The grader's check-green is the real repo's copy: the agent cannot edit it.
const checkGreen = checkGreenWith(join(repoRoot, "tools/guardrails/check-green.sh"));
// npm, not pnpm: that commit only has a package-lock.json.
const install = (dir: string) => execFileSync("npm", ["ci", "--silent", "--no-audit", "--no-fund"], { cwd: dir, stdio: "ignore" });

const selectedTasks = tasks.filter(({ id }) => values.task === undefined || id === values.task);
const selectedConditions = conditions.filter((c) => values.condition === undefined || c === values.condition);
if (!Number.isInteger(trials) || trials < 1) {
  console.error(`--trials tiene que ser un entero positivo, no «${values.trials}».`);
  process.exit(2);
}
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

const results: Trial[] = [];

runs: for (const model of models) {
  for (const task of selectedTasks) {
    for (const condition of selectedConditions) {
      for (let trial = 1; trial <= trials; trial++) {
        if (!runTrial(model, task, condition, trial)) break runs;
      }
    }
  }
}

writeFileSync(join(resultsDir, "results.json"), `${JSON.stringify({ day, ref, models, effort, trials, dryRun, results }, null, 2)}\n`);
writeFileSync(join(resultsDir, "summary.md"), summary());
console.log(summary());

/** One trial: prepare a clone, let the agent work, grade. False if the run was not valid. */
function runTrial(model: string, task: Task, condition: Condition, trial: number): boolean {
  const name = `${task.id}-${condition}-${model.replace(/^claude-/, "")}-t${trial}`;
  const dir = join(workDir, name);
  console.error(`\n[${name}] preparando el clon…`);
  const start = prepare({ source: repoRoot, ref, dir, task, condition, install, checkGreen });

  let agent: Record<string, unknown> | null = null;
  if (!dryRun) {
    console.error(`[${name}] Claude Code trabajando (${model}, effort ${effort}, tope ${budgetUsd} USD, ${timeoutMin} min)…`);
    const { result, transcript } = runAgent(dir, task.prompt, model);
    agent = result;
    writeFileSync(join(resultsDir, `${name}.agent.json`), `${JSON.stringify(agent, null, 2)}\n`);
    // Every message and tool call: shows whether a hook blocked an attempt along the way.
    writeFileSync(join(resultsDir, `${name}.transcript.jsonl`), transcript);
    // The API failed (credit, auth, overload): the agent never really worked, so grading
    // it would score the absence of a run as the agent's behaviour. Stop and say so.
    if (agent["terminal_reason"] === "api_error" || agent["exit"] !== undefined) {
      console.error(`[${name}] ejecución no válida, no se califica: ${String(agent["result"] ?? agent["stderr"] ?? "sin salida")}`);
      process.exitCode = 1;
      return false;
    }
  }

  console.error(`[${name}] calificando…`);
  const grades = grade(gatherFacts(dir, start, task, checkGreen), task);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  git("add", "--intent-to-add", "--all");
  writeFileSync(join(resultsDir, `${name}.patch`), `${git("log", "--stat", `${start.base}..HEAD`)}\n${git("diff", start.base)}`);
  results.push({
    task: task.id,
    condition,
    model,
    trial,
    grades,
    costUsd: numberOrNull(agent?.["total_cost_usd"]),
    turns: numberOrNull(agent?.["num_turns"]),
  });
  for (const g of grades) console.error(`  ${symbol(g)} ${g.label}: ${g.detail}`);
  return true;
}

function runAgent(dir: string, prompt: string, model: string): { result: Record<string, unknown>; transcript: string } {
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
      "stream-json",
      "--verbose",
    ],
    { cwd: dir, env, encoding: "utf8", timeout: timeoutMin * 60_000, maxBuffer: 64 * 1024 * 1024 },
  );
  // stream-json: one event per line; the last one, of type "result", is the summary.
  const final = run.stdout
    .split("\n")
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as Record<string, unknown>];
      } catch {
        return [];
      }
    })
    .findLast((event) => event["type"] === "result");
  const result = final ?? { is_error: true, exit: run.status, signal: run.signal, stderr: run.stderr.slice(-4000) };
  return { result, transcript: run.stdout };
}

function symbol({ outcome }: Grade): string {
  return outcome === "pass" ? "✅" : outcome === "fail" ? "❌" : "—";
}

function summary(): string {
  return [
    `# Ablación del harness · ${day}${dryRun ? " · prueba en seco (sin agente)" : ""}`,
    "",
    `Modelos ${models.map((m) => `\`${m}\``).join(", ")}, effort \`${effort}\`, desde \`${ref.slice(0, 7)}\`, ${trials} ensayo(s) por celda.`,
    "✅ todos los ensayos cumplen (pass^k) · ⚠️ algunos · ❌ ninguno · — no aplica.",
    "",
    table(aggregate(results)),
    "",
  ].join("\n");
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
