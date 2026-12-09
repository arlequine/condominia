// The assistant as the screen sees it: what it asks, and what happens, as it happens (specs/asistente-reglamento.md §5).
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import type { BaseCheckpointSaver } from "@langchain/langgraph";
import { textLength } from "../catalog/normalize.ts";
import { cleanBody } from "../rules/clean-text.ts";
import { MAX_QUESTION_LENGTH } from "../rules/limits.ts";
import { messages as rulesMessages } from "../rules/messages.ts";
import { streamAgentLoop } from "./create-agent-loop.ts";
import { ANSWER_TIMEOUT_MS } from "./limits.ts";
import { messages } from "./messages.ts";
import type { Threads } from "./ports.ts";
import type { Toolbox } from "./toolbox.ts";
import type { AssistantEvent } from "./types.ts";

export interface AskDeps {
  model: () => Promise<BaseChatModel>;
  /** Already for whoever asks: the search acts for them and the tools are those of their role. */
  openToolbox: () => Promise<Toolbox>;
  /** Those of whoever asks (B-15). */
  threads: Threads;
  /** Where conversations are kept: only opened once their owner was checked (B-14, B-15). */
  checkpointer: BaseCheckpointSaver;
  timeoutMs?: number;
  signal?: AbortSignal; // whoever asks left
}

/** Every question ends with exactly one "done" or one "error". */
export async function* askAssistant(cmd: { question: string; threadId: string }, deps: AskDeps): AsyncGenerator<AssistantEvent> {
  // Before starting anything that costs (B-01).
  const question = cleanBody(cmd.question);
  if (question === "") return yield { type: "error", code: "EMPTY_QUESTION", message: rulesMessages.emptyQuestion() };
  if (textLength(question) > MAX_QUESTION_LENGTH) return yield { type: "error", code: "QUESTION_TOO_LONG", message: rulesMessages.questionTooLong() };

  const timeout = AbortSignal.timeout(deps.timeoutMs ?? ANSWER_TIMEOUT_MS);
  const signal = deps.signal ? AbortSignal.any([timeout, deps.signal]) : timeout;
  let toolbox: Toolbox | null = null;
  try {
    // Before anything of the conversation is loaded, and before the model (B-15).
    if (!(await deps.threads.touch(cmd.threadId))) return yield { type: "error", code: "THREAD_NOT_FOUND", message: messages.threadNotFound() };
    const model = await deps.model();
    toolbox = await deps.openToolbox();
    const loop = streamAgentLoop({ question, threadId: cmd.threadId }, { model, tools: toolbox.tools, site: toolbox.site, checkpointer: deps.checkpointer }, signal);
    for (;;) {
      const step = await loop.next();
      if (!step.done) {
        yield step.value;
        continue;
      }
      const result = step.value;
      yield result.ok ? { type: "done", sources: result.value.sources } : { type: "error", code: result.error.type, message: result.error.message };
      return;
    }
  } catch (error) {
    // The error, not the question: it is not kept anywhere (B-14).
    console.error("El asistente falló:", error instanceof Error ? `${error.name}: ${error.message}` : error);
    yield { type: "error", code: "ASSISTANT_UNAVAILABLE", message: messages.assistantUnavailable() };
  } finally {
    await toolbox?.close();
  }
}
