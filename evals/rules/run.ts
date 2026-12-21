// Measures the search of the rules with the real provider (HU-12, P-03). It calls Voyage, so a person runs it:
//   node --env-file=.env.local evals/rules/run.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { embeddingText } from "../../src/rules/index-pending-articles.ts";
import { splitIntoChunks } from "../../src/rules/split-into-chunks.ts";
import { VoyageEmbedder } from "../../src/rules/voyage/voyage-embedder.ts";
import { articles, cases } from "./cases.ts";
import { answerSimilarity, chooseMinimum, score } from "./measure.ts";

const embedder = new VoyageEmbedder({ apiKey: process.env["VOYAGE_API_KEY"] ?? "" });
async function embed(texts: string[], kind: "document" | "query"): Promise<number[][]> {
  const result = await embedder.embed(texts, kind);
  if (!result.ok) process.exit(1);
  return result.value;
}

// The same texts the application sends, in a single call.
const chunks = Object.entries(articles).flatMap(([title, body]) => splitIntoChunks(body).map((content) => ({ title, text: embeddingText(title, content) })));
const chunkVectors = await embed(
  chunks.map((chunk) => chunk.text),
  "document",
);
const questionVectors = await embed(
  cases.map((c) => c.question),
  "query",
);

// Voyage's vectors have length 1: their dot product is the cosine similarity.
const dot = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0);
const outcomes = cases.map((c, q) => ({
  ...c,
  ranked: chunks.map(({ title }, i) => ({ title, similarity: dot(questionVectors[q]!, chunkVectors[i]!) })).sort((a, b) => b.similarity - a.similarity),
}));
const of = (set: string) => outcomes.filter((o) => o.set === set);
const minimum = chooseMinimum(of("tuning"));

const lines = [
  "# Búsqueda del reglamento: medición con Voyage",
  "",
  `${new Date().toISOString().slice(0, 10)} · \`voyage-4\` · ${chunks.length} fragmentos · similitud mínima elegida con el ajuste: **${minimum}**`,
  "",
  "| Conjunto | Mínimo | Correcto en primer lugar | Correcto entre los 5 | Sin respuesta y sin resultados |",
  "|---|---|---|---|---|",
  ...["tuning", "holdout"].flatMap((set) =>
    [-1, minimum].map((min) => {
      const s = score(of(set), min);
      return `| ${set === "tuning" ? "Ajuste" : "Reserva"} | ${min === -1 ? "ninguno" : min} | ${s.first} de ${s.answerable} | ${s.found} de ${s.answerable} | ${s.silent} de ${s.unanswerable} |`;
    }),
  ),
  "",
  "## Detalle",
  "",
  "| Conjunto | Pregunta | Esperado | Similitud de lo esperado | Primer resultado | Su similitud |",
  "|---|---|---|---|---|---|",
  ...outcomes.map((o) => {
    const top = o.ranked[0]!;
    return `| ${o.set === "tuning" ? "Ajuste" : "Reserva"} | ${o.question} | ${o.expected ?? "—"} | ${answerSimilarity(o)?.toFixed(3) ?? "—"} | ${top.title} | ${top.similarity.toFixed(3)} |`;
  }),
];
const file = join(import.meta.dirname, "results", `voyage-4-${new Date().toISOString().slice(0, 16).replace(":", "-")}.md`);
writeFileSync(file, `${lines.join("\n")}\n`);
console.log(`${lines.join("\n")}\n\n${file}`);
