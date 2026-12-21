// Calibrates the G3 exemption judge against a person's verdicts (S6, topic 6).
// Each labeled case goes through the reviewer's own prompt (buildPrompt) and judge model,
// several trials per case; calibrate.ts compares the result with the person's labels.
//
// It starts Claude Code with your session (`claude -p`), so a person runs it:
//   node evals/judge/run.ts --dry-run                       baselines only, no model (free)
//   node evals/judge/run.ts                                 claude-opus-5-5, held-out set, 3 trials per case
//   node evals/judge/run.ts --set dev                       the first 12 cases, for development
//   node evals/judge/run.ts --model claude-haiku-5-5 --trials 1
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { buildPrompt, type ModelReply } from "../../tools/guardrails/adr-review/review.ts";
import { calibrate, type Calibration, type CaseResult } from "./calibrate.ts";
import * as sets from "./cases.ts";
import { createCliJudge } from "./cli-judge.ts";

const { values } = parseArgs({
  options: {
    "dry-run": { type: "boolean" },
    model: { type: "string", multiple: true },
    trials: { type: "string", default: "3" },
    effort: { type: "string", default: "medium" },
    set: { type: "string", default: "holdout" },
  },
});
const dryRun = values["dry-run"] ?? false;
const models = values.model ?? ["claude-opus-5-5"];
const trials = Number(values.trials);
if (values.set !== "holdout" && values.set !== "dev") {
  console.error(`--set tiene que ser «holdout» o «dev», no «${values.set}».`);
  process.exit(2);
}
// dev: the first 12 cases, whose disagreements were already discussed. holdout: the measure.
const holdout = values.set === "holdout";
const cases = holdout ? sets.holdout : sets.cases;
const labeling = holdout ? sets.holdoutLabeling : sets.labeling;
if (!Number.isInteger(trials) || trials < 1) {
  console.error(`--trials tiene que ser un entero positivo, no «${values.trials}».`);
  process.exit(2);
}

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
// The policy as main had it when the cases were labeled, frozen so reruns compare.
const policyCommit = "6fa10bdf2773aa977f9219a4378404e3893d204e";
const adrPolicy = execFileSync("git", ["show", `${policyCommit}:docs/adr/README.md`], { cwd: repoRoot, encoding: "utf8" });

// Trivial judges: what agreement looks like without any judgement at all.
const always = (verdict: "accepted" | "rejected"): CaseResult[] =>
  cases.map(({ id, human }) => ({ id, human, replies: [{ kind: "verdict", verdict: { verdict, reason: "" } }] }));
const baselines = { "siempre acepta": calibrate(always("accepted")), "siempre rechaza": calibrate(always("rejected")) };

const stamp = new Date().toISOString().slice(0, 16).replace(":", "-");
const dir = join(repoRoot, "evals/judge/results", `judge-${stamp}${dryRun ? "-dry-run" : ""}`);

const measured: { model: string; results: CaseResult[]; calibration: Calibration }[] = [];
if (!dryRun) {
  for (const model of models) {
    const judge = createCliJudge(model, values.effort);
    const results: CaseResult[] = [];
    for (const c of cases) {
      const prompt = buildPrompt({ reason: c.reason, changes: [c.change], adrPolicy });
      const replies: ModelReply[] = [];
      for (let trial = 1; trial <= trials; trial++) {
        try {
          replies.push((await judge(prompt)).reply);
        } catch (error) {
          // A failed call is not a verdict: stop instead of calibrating against a gap.
          // What was already answered is kept, with the error, but never summarized.
          const message = `Caso ${c.id}, ensayo ${trial} (${model}): ${(error as Error).message}`;
          const partial = [
            ...measured.map((m) => ({ model: m.model, results: m.results })),
            { model, results: [...results, { id: c.id, human: c.human, replies }] },
          ];
          mkdirSync(dir, { recursive: true });
          writeFileSync(join(dir, "incomplete.json"), `${JSON.stringify({ error: message, partial }, null, 2)}\n`);
          console.error(`${message}\nMe detengo sin calificar. Lo parcial queda en ${join(dir, "incomplete.json")}`);
          process.exit(1);
        }
        console.error(`${model} · caso ${c.id} · ensayo ${trial}: ${describe(replies.at(-1)!)}`);
      }
      results.push({ id: c.id, human: c.human, replies });
    }
    measured.push({ model, results, calibration: calibrate(results) });
  }
}

mkdirSync(dir, { recursive: true });
writeFileSync(
  join(dir, "results.json"),
  `${JSON.stringify({ stamp, set: values.set, policyCommit, labeling, trials, effort: values.effort, baselines, measured }, null, 2)}\n`,
);
writeFileSync(join(dir, "summary.md"), summary());
console.log(summary());
console.error(`\nDetalle: ${dir}`);

function summary(): string {
  const rows = [
    ...Object.entries(baselines).map(([name, c]) => row(`_${name}_ (línea base)`, c)),
    ...measured.map(({ model, calibration }) => row(`\`${model}\``, calibration)),
  ];
  const perCase = measured.flatMap(({ model, results, calibration }) => [
    "",
    `### \`${model}\` caso a caso`,
    "",
    "| # | Cambio | Persona | Juez (ensayos) | ¿Coinciden? | Razón del juez (primer ensayo) |",
    "|---|---|---|---|---|---|",
    ...calibration.cases.map((s) => {
      const c = cases.find(({ id }) => id === s.id)!;
      const replies = results.find(({ id }) => id === s.id)!.replies;
      const first = replies.find((r) => r.kind === "verdict");
      return `| ${s.id} | ${c.change.kind === "added" ? "añade" : "quita"} \`${c.change.name}\` (${c.change.section}) | ${letter(s.human)} | ${replies.map(describe).join(" ")} | ${s.judge === s.human ? "sí" : "**no**"} | ${first?.kind === "verdict" ? first.verdict.reason.replaceAll("|", "\\|") : "-"} |`;
    }),
  ]);
  return [
    `# Calibración del juez de excepciones · ${stamp}${dryRun ? " · prueba en seco (solo líneas base)" : ""}`,
    "",
    `Conjunto \`${values.set}\`. Etiquetas: ${labeling.by}, ${labeling.date}, a ciegas. ${cases.length} casos, ${trials} ensayo(s) por caso, effort \`${values.effort}\`, vía \`claude -p\`.`,
    "",
    "| Juez | Acuerdo | Kappa | Falsas aceptaciones | Falsos rechazos | Sin decidir | Inestables |",
    "|---|---|---|---|---|---|---|",
    ...rows,
    ...verdicts(),
    ...perCase,
    "",
  ].join("\n");
}

/** Against the bar set before measuring: only the held-out set can pass or fail it. */
function verdicts(): string[] {
  if (!holdout) return [];
  const { minAgreement, maxFalseAccepts } = sets.bar;
  return [
    "",
    `Listón, fijado antes de medir: acuerdo de al menos ${minAgreement * 100} % y como máximo ${maxFalseAccepts} falsas aceptaciones.`,
    ...measured.map(({ model, calibration: c }) => {
      const passes = c.agreement >= minAgreement && c.falseAcceptIds.length <= maxFalseAccepts;
      return `- \`${model}\`: **${passes ? "lo supera" : "no lo supera"}**.`;
    }),
  ];
}

function row(name: string, c: Calibration): string {
  const ids = (list: number[]) => (list.length === 0 ? "0" : `${list.length} (${list.join(", ")})`);
  return `| ${name} | ${(c.agreement * 100).toFixed(0)} % | ${c.kappa === null ? "-" : c.kappa.toFixed(2)} | ${ids(c.falseAcceptIds)} | ${ids(c.falseRejectIds)} | ${c.matrix.undecided} | ${ids(c.unstableIds)} |`;
}

function describe(reply: ModelReply): string {
  return reply.kind === "verdict" ? letter(reply.verdict.verdict) : reply.kind === "refusal" ? "rechazo" : "ilegible";
}

function letter(verdict: "accepted" | "rejected"): string {
  return verdict === "accepted" ? "A" : "R";
}
