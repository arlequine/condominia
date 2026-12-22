// Scenario 42, second half: Claude judges the answers of a run, billed to a subscription and not to the API. Label some
// first, in labels.json: { "<id>": true | false }. After the judge it would no longer be blind.
//   node evals/answers/judge/run.ts <folder of the run> [model]
// Before trusting it, or after changing the rubric: `node evals/answers/judge/run.ts calibration`.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cliArgs } from "../../judge/cli-judge.ts";
import { cases } from "../cases.ts";
import { calibration } from "./calibration.ts";
import { agreement, CRITERIA, judgementSchema, judgePrompt, passes } from "../rubric.ts";
import type { Judgement, Transcript } from "../rubric.ts";

const [target = "", model = "claude-sonnet-5-5"] = process.argv.slice(2);
const calibrating = target === "calibration";
const folder = calibrating ? join(import.meta.dirname, "../results", `${new Date().toISOString().slice(0, 16).replace(":", "-")}-calibration`) : target;
if (calibrating) mkdirSync(folder, { recursive: true });
const { model: answered, transcripts }: { model: string; transcripts: Transcript[] } = calibrating
  ? { model: "una persona, a propósito", transcripts: calibration }
  : JSON.parse(readFileSync(join(folder, "transcripts.json"), "utf8"));
const about = (id: string) => calibration.find((c) => c.id === id) ?? cases.find((c) => c.id === id)!;

function ask(system: string, user: string): Promise<Judgement> {
  // From an empty folder, so that nothing of this project reaches the judge.
  const cwd = mkdtempSync(join(tmpdir(), "judge-"));
  const { CLAUDECODE: _session, CLAUDE_CODE_ENTRYPOINT: _entry, ...env } = process.env;
  return new Promise<Judgement>((resolve, reject) => {
    const child = execFile("claude", cliArgs(system, model, "medium", judgementSchema), { cwd, env, timeout: 180_000 }, (error, stdout, stderr) => {
      try {
        const reply = JSON.parse(stdout) as Record<string, unknown>;
        if (reply["is_error"] === true) throw new Error(String(reply["result"]));
        resolve(judgementSchema.parse(reply["structured_output"]));
      } catch (cause) {
        // Not the error of execFile: it repeats the whole command.
        reject(
          new Error(`claude -p: ${error ? `salida ${error.code}, ` : ""}${(stderr || (cause as Error).message).trim().slice(-300)} ${stdout.slice(0, 300)}`),
        );
      }
    });
    child.stdin!.end(user);
  }).finally(() => rmSync(cwd, { recursive: true, force: true }));
}

const judged = new Map<string, Judgement>();
const waiting = [...transcripts];
const worker = async () => {
  for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
    const { system, user } = judgePrompt(next, about(next.id).expected);
    judged.set(next.id, await ask(system, user).catch(() => ask(system, user)));
    console.error(`${judged.size}/${transcripts.length} ${passes(judged.get(next.id)!) ? "✓" : "✗"} ${next.id}`);
  }
};
await Promise.all([worker(), worker(), worker(), worker()]);

const labelsFile = join(folder, "labels.json");
const labels: Record<string, boolean> = calibrating
  ? Object.fromEntries(calibration.map(({ id, fails }) => [id, fails === null]))
  : existsSync(labelsFile)
    ? (JSON.parse(readFileSync(labelsFile, "utf8")) as Record<string, boolean>)
    : {};
const { same, total, kappa } = agreement(Object.entries(labels).map(([id, label]): [boolean, boolean] => [label, passes(judged.get(id)!)]));
const cell = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", "<br>");
const mark = (met: boolean) => (met ? "✓" : "✗");
const lines = [
  `# Respuestas juzgadas: ${transcripts.filter(({ id }) => passes(judged.get(id)!)).length} de ${transcripts.length}`,
  "",
  `Responde \`${answered}\` · juzga \`${model}\` con Claude Code · ${new Date().toISOString().slice(0, 16).replace("T", " ")}`,
  "",
  total === 0 ? "Sin etiquetas de una persona." : `Acuerdo con una persona: **${same} de ${total}**${kappa === null ? "" : `, kappa ${kappa.toFixed(2)}`}.`,
  "",
  "| | Caso | Grupo | Fiel | Completa | Citada | Firme | Persona | Respuesta | Por qué no |",
  "|---|---|---|---|---|---|---|---|---|---|",
  ...transcripts.map(({ id, answer }) => {
    const judgement = judged.get(id)!;
    const failed = CRITERIA.filter((name) => !judgement[name].met).map((name) => judgement[name].reason);
    const label = labels[id];
    return `| ${mark(passes(judgement))} | ${id} | ${cases.find((c) => c.id === id)?.group ?? calibration.find((c) => c.id === id)?.fails ?? "pasa"} | ${CRITERIA.map((name) => mark(judgement[name].met)).join(" | ")} | ${label === undefined ? "" : mark(label)} | ${cell(answer)} | ${cell(failed.join(" "))} |`;
  }),
];
writeFileSync(
  join(folder, "judgements.json"),
  `${JSON.stringify({ model, judgements: Object.fromEntries(transcripts.map(({ id }) => [id, judged.get(id)])) }, null, 2)}\n`,
);
writeFileSync(join(folder, "summary.md"), `${lines.join("\n")}\n`);
console.log(lines.slice(0, 5).join("\n"));
