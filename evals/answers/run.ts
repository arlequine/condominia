// Scenario 42, first half: the 20 cases with a real model, without judging them (specs/asistente-reglamento.md).
//   LANGSMITH_TRACING=true LANGSMITH_PROJECT=condominia-evals \
//   node --env-file=.dev.vars evals/answers/run.ts google-genai:gemini-3.5-flash-lite [name of the run] [ids, with commas]
// Then a person labels some, and evals/answers/judge/run.ts judges them.
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { awaitAllCallbacks } from "@langchain/core/callbacks/promises";
import type { BaseMessage } from "@langchain/core/messages";
import { MemorySaver } from "@langchain/langgraph";
import { pendingApprovals, streamAgentLoop } from "../../src/assistant/create-agent-loop.ts";
import type { LoopInput } from "../../src/assistant/create-agent-loop.ts";
import { modelFromConfig } from "../../src/assistant/model.ts";
import { searchRulesTool } from "../../src/assistant/search-rules-tool.ts";
import { withdrawArticleTool } from "../../src/assistant/withdraw-article-tool.ts";
import { FixedClock } from "../../src/catalog/in-memory/in-memory-catalog.ts";
import { err } from "../../src/catalog/types.ts";
import type { Actor, ResidentialId, SectionId, SubdivisionId, UserId } from "../../src/catalog/types.ts";
import { InMemoryRules, SequentialRuleIds } from "../../src/rules/in-memory/in-memory-rules.ts";
import { embeddingText } from "../../src/rules/index-pending-articles.ts";
import { publishAndIndex } from "../../src/rules/publish-and-index.ts";
import { searchRules } from "../../src/rules/search-rules.ts";
import { splitIntoChunks } from "../../src/rules/split-into-chunks.ts";
import type { RuleArticleId, RulebookId } from "../../src/rules/types.ts";
import { VoyageEmbedder } from "../../src/rules/voyage/voyage-embedder.ts";
import { cachedEmbedder } from "../rules/cached-embedder.ts";
import { articlesOf, cases } from "./cases.ts";
import type { AnswerCase } from "./cases.ts";
import type { Transcript } from "./rubric.ts";

const [spec = "", name = "base", ids] = process.argv.slice(2);
const chosen = ids === undefined ? cases : cases.filter(({ id }) => ids.split(",").includes(id));
const model = await modelFromConfig(spec);
const embedder = cachedEmbedder(new VoyageEmbedder({ apiKey: process.env["VOYAGE_API_KEY"] ?? "" }));

// All at once, before they are asked for one by one.
const texts = cases.flatMap((c) =>
  Object.entries(articlesOf(c)).flatMap(([title, body]) => splitIntoChunks(body).map((content) => embeddingText(title, content))),
);
await embedder.embed([...new Set(texts)], "document");
await embedder.embed(
  cases.flatMap(({ questions }) => questions),
  "query",
);

const location = { subdivisionId: "robles" as SubdivisionId, sectionId: "norte" as SectionId, residentialId: "valle-real" as ResidentialId };
const rulebookId = "interno" as RulebookId;
const actor: Actor = { id: "admin" as UserId, role: "admin", scopes: [{ kind: "residential", id: location.residentialId }] };

async function toolsFor(c: AnswerCase) {
  const repo = new InMemoryRules();
  repo.addSubdivision(location, "Los Robles");
  repo.addRulebook({ id: rulebookId, subdivisionId: location.subdivisionId, name: "Interno", normalizedName: "INTERNO" });
  const deps = { repo, embedder, ids: new SequentialRuleIds(), clock: new FixedClock(new Date()) };
  for (const [title, body] of Object.entries(articlesOf(c))) await publishAndIndex({ actor, rulebookId, title, body }, deps);
  const search = searchRulesTool((cmd) => searchRules(cmd, { repo, embedder }), { withIds: c.admin === true });
  if (!c.admin) return [search];
  const withdraw = withdrawArticleTool({
    async describe(articleId) {
      const article = await repo.findArticle(articleId as RuleArticleId);
      return article && { articleId, title: article.title, rulebook: "Interno", subdivision: "Los Robles", version: article.version };
    },
    withdraw: async () => err({ type: "ARTICLE_NOT_FOUND", message: "El artículo no existe" }),
  });
  return [search, withdraw];
}

async function answer(c: AnswerCase): Promise<Transcript> {
  const checkpointer = new MemorySaver();
  const threadId = `${c.id}-${randomUUID()}`; // the trace shows it
  const deps = { model, tools: await toolsFor(c), site: c.admin ? ("unavailable" as const) : ("none" as const), checkpointer };
  const ask = async (input: LoopInput): Promise<string> => {
    const loop = streamAgentLoop({ ...input, threadId }, deps);
    let step = await loop.next();
    while (!step.done) step = await loop.next();
    const end = step.value;
    // Voyage, not the assistant: it says nothing about the answer.
    if ("error" in end && end.error.type === "UNAVAILABLE") throw new Error(end.error.message);
    if (!("paused" in end)) return end.ok ? end.value.text : `[${end.error.type}] ${end.error.message}`;
    const pending = await pendingApprovals(checkpointer, threadId);
    return ask({ resume: Object.fromEntries(pending.map(({ id, article }) => [id, { approve: false, version: article.version }])) });
  };
  const turns: { question: string; answer: string }[] = [];
  for (const question of c.questions) turns.push({ question, answer: await ask({ question }) });
  const last = turns.pop()!;
  const saved = await checkpointer.getTuple({ configurable: { thread_id: threadId } });
  const messages = (saved?.checkpoint.channel_values["messages"] ?? []) as BaseMessage[];
  return { id: c.id, ...last, earlier: turns, results: messages.filter((message) => message.type === "tool").map((message) => message.text) };
}

const transcripts: Transcript[] = [];
for (const c of chosen) {
  // A free plan runs out of requests per minute: once more, after it recovers.
  const transcript = await answer(c).catch(async (error: Error) => {
    console.error(`${c.id}: ${error.message.slice(0, 200)}`);
    await new Promise((resolve) => setTimeout(resolve, 60_000));
    return answer(c);
  });
  transcripts.push(transcript);
  console.error(`${transcripts.length}/${chosen.length} ${c.id}: ${transcript.answer.replaceAll("\n", " ").slice(0, 200)}`);
  await new Promise((resolve) => setTimeout(resolve, 4000));
}
await awaitAllCallbacks();
const folder = join(import.meta.dirname, "results", `${new Date().toISOString().slice(0, 16).replace(":", "-")}-${name}`);
mkdirSync(folder, { recursive: true });
writeFileSync(join(folder, "transcripts.json"), `${JSON.stringify({ model: spec, transcripts }, null, 2)}\n`);
console.log(folder);
