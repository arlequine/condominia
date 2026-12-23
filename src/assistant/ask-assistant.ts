// The assistant as the screen sees it: what it asks, and what happens, as it happens (specs/asistente-reglamento.md §5).
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import type { BaseCheckpointSaver } from "@langchain/langgraph";
import { textLength } from "../catalog/normalize.ts";
import { cleanBody } from "../rules/clean-text.ts";
import { MAX_QUESTION_LENGTH } from "../rules/limits.ts";
import { messages as rulesMessages } from "../rules/messages.ts";
import { pendingApprovals, streamAgentLoop } from "./create-agent-loop.ts";
import type { LoopInput } from "./create-agent-loop.ts";
import { ANSWER_TIMEOUT_MS } from "./limits.ts";
import { messages } from "./messages.ts";
import type { Threads } from "./ports.ts";
import type { Toolbox } from "./toolbox.ts";
import { turnOffTracing } from "./tracing.ts";
import { describeFailure } from "./transient-failure.ts";
import type { AssistantEvent } from "./types.ts";
import type { WithdrawalDecision } from "./withdraw-article-tool.ts";

export interface AskDeps {
  model: () => Promise<BaseChatModel>;
  /** Only loaded if the model fails twice (B-24). */
  fallback?: () => Promise<BaseChatModel>;
  /** Already for whoever asks: the search acts for them and the tools are those of their role. */
  openToolbox: () => Promise<Toolbox>;
  /** Those of whoever asks (B-15). */
  threads: Threads;
  /** Where conversations are kept: only opened once their owner was checked (B-14, B-15). */
  checkpointer: BaseCheckpointSaver;
  timeoutMs?: number;
  startTimeoutMs?: number;
  signal?: AbortSignal; // whoever asks left
}

/** Every question ends with exactly one "done", one "approval" or one "error". */
export async function* askAssistant(cmd: { question: string; threadId: string }, deps: AskDeps): AsyncGenerator<AssistantEvent> {
  // Before starting anything that costs (B-01).
  const question = cleanBody(cmd.question);
  if (question === "") return yield { type: "error", code: "EMPTY_QUESTION", message: rulesMessages.emptyQuestion() };
  if (textLength(question) > MAX_QUESTION_LENGTH) return yield { type: "error", code: "QUESTION_TOO_LONG", message: rulesMessages.questionTooLong() };
  // A pending approval is left behind: the model receives it as rejected (B-18, history.ts).
  yield* run({ question }, cmd.threadId, deps);
}

/**
 * Resumes a paused question with what the person decided, with the same events (B-18, B-20). All the pending
 * approvals at once, each with the version the server kept when it paused: nothing of it comes from the browser.
 */
export async function* decideApprovals(
  cmd: { threadId: string; decisions: { id: string; approve: boolean }[] },
  deps: AskDeps,
): AsyncGenerator<AssistantEvent> {
  yield* run({ decisions: cmd.decisions }, cmd.threadId, deps);
}

async function* run(
  input: { question: string } | { decisions: { id: string; approve: boolean }[] },
  threadId: string,
  deps: AskDeps,
): AsyncGenerator<AssistantEvent> {
  turnOffTracing(); // B-28
  const timeout = AbortSignal.timeout(deps.timeoutMs ?? ANSWER_TIMEOUT_MS);
  const signal = deps.signal ? AbortSignal.any([timeout, deps.signal]) : timeout;
  let toolbox: Toolbox | null = null;
  try {
    // Before anything of the conversation is loaded, and before the model (B-15, B-22).
    const outcome = "question" in input ? await deps.threads.ask(threadId) : (await deps.threads.touch(threadId)) ? "recorded" : "THREAD_NOT_FOUND";
    if (outcome === "THREAD_NOT_FOUND") return yield { type: "error", code: outcome, message: messages.threadNotFound() };
    if (outcome === "QUESTION_LIMIT") return yield { type: "error", code: outcome, message: messages.questionLimit() };
    let start: LoopInput;
    if ("question" in input) start = { question: input.question };
    else {
      const resume = await resumeWith(input.decisions, threadId, deps);
      if (resume === null) return yield { type: "error", code: "NOTHING_TO_DECIDE", message: messages.nothingToDecide() };
      start = { resume };
    }
    const model = await preparing(deps.model);
    // Those of the role it has now, also when it resumes (B-16, B-20).
    toolbox = await preparing(deps.openToolbox);
    const { startTimeoutMs, checkpointer } = deps;
    const fallback = deps.fallback && (() => preparing(deps.fallback!));
    const loop = streamAgentLoop(
      { ...start, threadId },
      { model, tools: toolbox.tools, site: toolbox.site, checkpointer, ...(fallback && { fallback }), ...(startTimeoutMs !== undefined && { startTimeoutMs }) },
      signal,
    );
    for (;;) {
      const step = await loop.next();
      if (!step.done) {
        yield step.value;
        continue;
      }
      const end = step.value;
      if ("paused" in end) yield { type: "approval", approvals: end.paused };
      else yield end.ok ? { type: "done", sources: end.value.sources } : { type: "error", code: end.error.type, message: end.error.message };
      return;
    }
  } catch (error) {
    if (!(error instanceof PreparationFailed)) console.error("El asistente falló:", describeFailure(error));
    yield { type: "error", code: "ASSISTANT_UNAVAILABLE", message: messages.assistantUnavailable() };
  } finally {
    await toolbox?.close();
  }
}

/** Already logged. */
class PreparationFailed extends Error {}

/**
 * The model and the tools, before they receive the question: how they fail tells what to configure, and can be logged
 * whole. After that, a message may repeat what was asked, which is not kept anywhere (B-14).
 */
async function preparing<T>(prepare: () => Promise<T>): Promise<T> {
  try {
    return await prepare();
  } catch (error) {
    console.error("El asistente falló:", String(error));
    throw new PreparationFailed();
  }
}

/** Exactly the pending ones, each one once; null otherwise. */
async function resumeWith(decisions: { id: string; approve: boolean }[], threadId: string, deps: AskDeps): Promise<Record<string, WithdrawalDecision> | null> {
  const pending = new Map((await pendingApprovals(deps.checkpointer, threadId)).map(({ id, article }) => [id, article]));
  const decided = new Set(decisions.map(({ id }) => id));
  const exact = pending.size > 0 && decided.size === decisions.length && decided.size === pending.size && [...decided].every((id) => pending.has(id));
  if (!exact) return null;
  return Object.fromEntries(decisions.map(({ id, approve }) => [id, { approve, version: pending.get(id)!.version }]));
}
