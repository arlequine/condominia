// Scenario 16 of specs/asistente-reglamento.md: the 40 questions of evals/rules with a real model. It costs money, so
// a person runs it, with the model as `provider:model`:
//   node --env-file=.dev.vars evals/assistant/run.ts anthropic:claude-sonnet-5-5
// With LANGSMITH_TRACING=true LANGSMITH_PROJECT=condominia-evals before it, each step, its time and its cost reach LangSmith.
// Only here, where everything is made up: a trace has the question as it was written, also what B-25 hides from the model.
// EVAL_PAUSE_MS waits between questions, for providers with few requests per minute. Progress goes to stderr.
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { MemorySaver } from "@langchain/langgraph";
import { createAgentLoop } from "../../src/assistant/create-agent-loop.ts";
import { modelFromConfig } from "../../src/assistant/model.ts";
import { searchRulesTool } from "../../src/assistant/search-rules-tool.ts";
import { FixedClock } from "../../src/catalog/in-memory/in-memory-catalog.ts";
import type { Actor, ResidentialId, SectionId, SubdivisionId, UserId } from "../../src/catalog/types.ts";
import { InMemoryRules, SequentialRuleIds } from "../../src/rules/in-memory/in-memory-rules.ts";
import { embeddingText } from "../../src/rules/index-pending-articles.ts";
import { publishAndIndex } from "../../src/rules/publish-and-index.ts";
import { searchRules } from "../../src/rules/search-rules.ts";
import { splitIntoChunks } from "../../src/rules/split-into-chunks.ts";
import type { RulebookId } from "../../src/rules/types.ts";
import { VoyageEmbedder } from "../../src/rules/voyage/voyage-embedder.ts";
import { cachedEmbedder } from "../rules/cached-embedder.ts";
import { articles, cases } from "../rules/cases.ts";
import type { Case } from "../rules/cases.ts";
import { grade, passes, shouldStop } from "./grade.ts";
import type { Graded } from "./grade.ts";

const spec = process.argv[2] ?? "";
const model = await modelFromConfig(spec);

const embedder = cachedEmbedder(new VoyageEmbedder({ apiKey: process.env["VOYAGE_API_KEY"] ?? "" }));

// All at once, before they are asked for one by one: two calls instead of one per article and per question.
const chunks = Object.entries(articles).flatMap(([title, body]) => splitIntoChunks(body).map((content) => embeddingText(title, content)));
await embedder.embed(chunks, "document");
await embedder.embed(
  cases.map(({ question }) => question),
  "query",
);

// The rules of evals/rules, published and indexed as the application does.
const repo = new InMemoryRules();
const location = { subdivisionId: "robles" as SubdivisionId, sectionId: "norte" as SectionId, residentialId: "valle-real" as ResidentialId };
repo.addSubdivision(location, "Los Robles");
repo.addRulebook({ id: "interno" as RulebookId, subdivisionId: location.subdivisionId, name: "Interno", normalizedName: "INTERNO" });
const admin: Actor = { id: "admin" as UserId, role: "admin", scopes: [{ kind: "residential", id: location.residentialId }] };
const deps = { repo, embedder, ids: new SequentialRuleIds(), clock: new FixedClock(new Date()) };
for (const [title, body] of Object.entries(articles)) await publishAndIndex({ actor: admin, rulebookId: "interno" as RulebookId, title, body }, deps);
if ((await repo.findPending()).length > 0) throw new Error("No se pudo indexar el reglamento");

const tools = [searchRulesTool((cmd) => searchRules(cmd, { repo, embedder }))];
const graded: (Case & Graded & { seconds: number })[] = [];
for (const c of cases) {
  const started = Date.now();
  // Each case is a conversation of its own: one question must not carry the others.
  const result = await createAgentLoop({ question: c.question, threadId: randomUUID() }, { model, tools, site: "none", checkpointer: new MemorySaver() }).catch(
    (error: Error) => {
      console.error(error.message);
      return { ok: false as const, error: { type: "UNAVAILABLE" as const, message: error.message } };
    },
  );
  graded.push({ ...c, ...grade(c.expected, result), seconds: (Date.now() - started) / 1000 });
  console.error(`${graded.length}/${cases.length} ${graded.at(-1)!.passed ? "✓" : "✗"} ${c.question}`);
  if (!graded.at(-1)!.passed) console.error(`   ${graded.at(-1)!.answer.slice(0, 300)}`);
  // Without credit, quota or a right key every question fails the same way: that is not a measurement.
  if (shouldStop(graded)) {
    console.error("Tres errores seguidos: revisa el modelo, la llave, el saldo y la cuota. No se guarda ningún resultado.");
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, Number(process.env["EVAL_PAUSE_MS"] ?? 0)));
}

const count = (answerable: boolean) => graded.filter((g) => (g.expected !== null) === answerable && g.passed).length;
const totals = { answerable: count(true), unanswerable: count(false) };
const seconds = graded.map((g) => g.seconds).sort((a, b) => a - b);
const cell = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", "<br>");
const lines = [
  `# Asistente: escenario 16 con \`${spec}\``,
  "",
  `${new Date().toISOString().slice(0, 16).replace("T", " ")} · ${passes(totals) ? "**Cumple**" : "**No cumple**"}: cita el artículo en ${totals.answerable} de 24 y dice "No encontré eso en el reglamento" en ${totals.unanswerable} de 16. Mediana: ${seconds[20]} s; la más lenta: ${seconds.at(-1)} s.`,
  "",
  "El script comprueba que cite o que diga que no encontró. Que no invente lo comprueba una persona leyendo esta tabla (en la S12, un juez).",
  "",
  "| | Pregunta | Esperado | Artículos consultados | Respuesta |",
  "|---|---|---|---|---|",
  ...graded.map((g) => `| ${g.passed ? "✓" : "✗"} | ${cell(g.question)} | ${g.expected ?? "—"} | ${g.sources.join(", ")} | ${cell(g.answer)} |`),
];
const file = join(import.meta.dirname, "results", `${spec.replace(":", "-")}-${new Date().toISOString().slice(0, 16).replace(":", "-")}.md`);
writeFileSync(file, `${lines.join("\n")}\n`);
console.log(`${lines.slice(0, 3).join("\n")}\n\n${file}`);
