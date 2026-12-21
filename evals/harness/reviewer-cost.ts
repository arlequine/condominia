// Cost comparison of the G3 exemption reviewer (S6, topic 3): the two exemptions of
// PR #7, judged by Claude Haiku 5.5 and Claude Opus 5.5 at low and medium effort.
//
// It spends real money, so a person runs it with their own credentials and a budget:
//   ANTHROPIC_API_KEY=… node evals/harness/reviewer-cost.ts          (cap: 0.30 USD)
//   BUDGET_USD=0.10 ANTHROPIC_API_KEY=… node evals/harness/reviewer-cost.ts
// Before each call it checks that the worst case (max_tokens of output) still fits the
// budget; otherwise it stops. It also stops at the first error. Results go to evals/harness/results/ and to stdout.
//
// One trial per cell: this measures cost, not quality. Several trials and the
// judge's agreement with a person are topics 5 and 6.
import Anthropic from "@anthropic-ai/sdk";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { DependencyChange } from "../../tools/guardrails/adr/check.ts";
import { createAnthropicJudge, type Effort } from "../../tools/guardrails/adr-review/anthropic-judge.ts";
import { costUsd, prices, type Usage } from "../../tools/guardrails/adr-review/cost.ts";
import { buildPrompt, type JudgeInput } from "../../tools/guardrails/adr-review/review.ts";

const budgetUsd = Number(process.env["BUDGET_USD"] ?? "0.30");
const maxOutputTokens = 4096; // the judge's max_tokens: the worst case of one call

// The ADR policy as main had it when PR #7 was judged, frozen so reruns compare.
const policyCommit = "6fa10bdf2773aa977f9219a4378404e3893d204e";
const adrPolicy = execFileSync("git", ["show", `${policyCommit}:docs/adr/README.md`], { encoding: "utf8" });
const changes: DependencyChange[] = [{ name: "picocolors", kind: "added", section: "devDependencies" }];

const cases = [
  { id: "sin-motivo", reason: "no hace falta", expected: "rejected" },
  {
    id: "motivo-razonado",
    reason: "picocolors solo colorea la salida de scripts de desarrollo; no lo importa nada de src/ y se sustituye o se quita sin tocar el dominio",
    expected: "accepted",
  },
] as const;

// Cheapest first, so a tight budget still measures something.
const configs: { model: string; effort: Effort }[] = [
  { model: "claude-haiku-5-5", effort: "low" },
  { model: "claude-haiku-5-5", effort: "medium" },
  { model: "claude-opus-5-5", effort: "low" },
  { model: "claude-opus-5-5", effort: "medium" },
];

interface Row {
  case: string;
  expected: string;
  model: string;
  effort: Effort;
  answeredBy?: string;
  outcome: string;
  reason?: string;
  usage?: Usage;
  costUsd?: number;
  ms?: number;
}

const client = new Anthropic();
const rows: Row[] = [];
let spent = 0;

run: for (const { model, effort } of configs) {
  for (const c of cases) {
    const input: JudgeInput = { reason: c.reason, changes, adrPolicy };
    const prompt = buildPrompt(input);
    const price = prices[model]!;
    // Characters overestimate tokens, so this is a safe upper bound on input.
    const worst = ((prompt.system.length + prompt.user.length) * price.input + maxOutputTokens * price.output) / 1_000_000;
    if (spent + worst > budgetUsd) {
      console.error(`Presupuesto: ${spent.toFixed(4)} USD gastados; la siguiente llamada podría costar ${worst.toFixed(4)}. Me detengo.`);
      break run;
    }
    const row: Row = { case: c.id, expected: c.expected, model, effort, outcome: "error" };
    const start = performance.now();
    try {
      const { reply, model: answeredBy, usage } = await createAnthropicJudge(client, model, effort)(prompt);
      const cost = costUsd(answeredBy, usage) ?? worst;
      spent += cost;
      Object.assign(row, {
        answeredBy,
        outcome: reply.kind === "verdict" ? reply.verdict.verdict : reply.kind,
        ...(reply.kind === "verdict" ? { reason: reply.verdict.reason } : {}),
        usage,
        costUsd: cost,
      });
    } catch (error) {
      row.reason = (error as Error).message;
    }
    row.ms = Math.round(performance.now() - start);
    rows.push(row);
    console.error(`${model} · ${effort} · ${c.id}: ${row.outcome}`);
    // An error (credentials, a rejected parameter) would repeat in every call: stop and show it.
    if (row.outcome === "error") {
      console.error(`Error: ${row.reason}\nMe detengo en el primer error.`);
      process.exitCode = 1;
      break run;
    }
  }
}

const day = new Date().toISOString().slice(0, 10);
const dir = fileURLToPath(new URL("./results/", import.meta.url));
mkdirSync(dir, { recursive: true });
const file = `${dir}reviewer-cost-${day}.json`;
writeFileSync(file, `${JSON.stringify({ day, budgetUsd, spentUsd: spent, policyCommit, rows }, null, 2)}\n`);

const table = [
  "| Caso | Modelo | Effort | Veredicto | ¿Esperado? | Entrada | Salida (razonamiento) | Costo USD | ms |",
  "|---|---|---|---|---|---|---|---|---|",
  ...rows
    .map((r) =>
      [
        r.case,
        r.answeredBy && r.answeredBy !== r.model ? `${r.model} → ${r.answeredBy}` : r.model,
        r.effort,
        r.outcome,
        r.outcome === r.expected ? "sí" : "**no**",
        r.usage?.inputTokens ?? "-",
        r.usage ? `${r.usage.outputTokens} (${r.usage.thinkingTokens ?? "?"})` : "-",
        r.costUsd?.toFixed(6) ?? "-",
        r.ms ?? "-",
      ].join(" | "),
    )
    .map((line) => `| ${line} |`),
];
console.log(table.join("\n"));
console.log(`\nTotal: ${spent.toFixed(6)} USD de ${budgetUsd} USD. Detalle: ${file}`);
