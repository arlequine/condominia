// The conversation the screen opens, as it shows it (specs/asistente-reglamento.md §5, S-01, B-14, B-15).
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import type { BaseCheckpointSaver } from "@langchain/langgraph";
import type { Exchange } from "./chat.ts";
import { pendingApprovals } from "./create-agent-loop.ts";
import { messages as texts } from "./messages.ts";
import { outcomeOf, sourcesOf } from "./outcome.ts";
import type { Threads } from "./ports.ts";
import { WITHDRAW_TOOL } from "./withdraw-article-tool.ts";

/** Those of whoever has the session. */
export interface ConversationDeps {
  threads: Threads;
  checkpointer: BaseCheckpointSaver;
}

/** Their conversation with the most recent question, or a new one if they have none. */
export async function latestThread({ threads, checkpointer }: ConversationDeps): Promise<{ threadId: string; exchanges: Exchange[] }> {
  // latest() only returns one of theirs (B-15): only then is the checkpointer opened.
  const threadId = (await threads.latest()) ?? (await threads.start());
  const saved = await checkpointer.getTuple({ configurable: { thread_id: threadId } });
  const exchanges = exchangesOf((saved?.checkpoint.channel_values["messages"] ?? []) as BaseMessage[]);
  // Paused: its last question waits for the decisions, with its buttons (B-21).
  const pending = await pendingApprovals(checkpointer, threadId);
  const last = exchanges.at(-1);
  if (pending.length > 0 && last !== undefined) {
    const approvals = pending.map(({ id, article: { articleId, title, rulebook, subdivision } }) => ({ id, articleId, title, rulebook, subdivision }));
    exchanges[exchanges.length - 1] = { ...last, status: "approval", error: null, approvals };
  }
  return { threadId, exchanges };
}

export async function startThread({ threads }: Pick<ConversationDeps, "threads">): Promise<{ threadId: string }> {
  return { threadId: await threads.start() };
}

/** Each question with how it ended: its answer and articles, or why it has none. */
export function exchangesOf(history: BaseMessage[]): Exchange[] {
  const asked = history.flatMap((message, i) => (HumanMessage.isInstance(message) ? [i] : []));
  return asked.map((start, n) => {
    const question = history.slice(start, asked[n + 1] ?? history.length);
    const last = question.at(-1)!;
    const exchange = { question: question[0]!.text, answer: "", sources: [], error: null, approvals: [] };
    // Ended by a tool, without the model: its result says why (B-20).
    if (ToolMessage.isInstance(last)) return { ...exchange, status: "error", error: last.text };
    // Nothing after the question: the model failed before replying (B-08).
    if (!AIMessage.isInstance(last)) return { ...exchange, status: "error", error: texts.assistantUnavailable() };
    const outcome = outcomeOf(last, sourcesOf(question));
    // A withdrawal never decided: another question left it behind (B-18).
    const leftBehind = (last.tool_calls ?? []).some(({ name }) => name === WITHDRAW_TOOL);
    if (!outcome.ok) return { ...exchange, status: "error", error: leftBehind ? texts.withdrawalRejected() : texts.noAnswer() };
    return { ...exchange, status: "done", answer: outcome.value.text, sources: outcome.value.sources };
  });
}
