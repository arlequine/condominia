// The loop of the assistant with LangChain's createAgent, which builds the graph (specs/asistente-reglamento.md, B-04 to B-07).
// The only one that pauses for an approval (B-18, ADR-0018).
import { AIMessage, AIMessageChunk, createAgent, createMiddleware, MiddlewareError, ToolMessage } from "langchain";
import type { BaseMessage } from "langchain";
import { Command } from "@langchain/langgraph";
import type { BaseCheckpointSaver, Interrupt } from "@langchain/langgraph";
import { err } from "../catalog/types.ts";
import type { Result } from "../catalog/types.ts";
import { sentToTheModel } from "./history.ts";
import { instructionsFor } from "./instructions.ts";
import { MAX_TURNS } from "./limits.ts";
import { resilientModel, RESTART } from "./resilient-model.ts";
import { outcomeOf, sourcesOf, thisQuestion } from "./outcome.ts";
import { SearchUnavailable, ToolRejection, WithdrawalConflict } from "./tool-errors.ts";
import type { Answer, Approval, AssistantDeps, AssistantError, AssistantLoop } from "./types.ts";
import { WITHDRAW_TOOL } from "./withdraw-article-tool.ts";
import type { ArticleToWithdraw, WithdrawalDecision } from "./withdraw-article-tool.ts";

// Not modelCallLimitMiddleware: it runs the tools of the last turn, and its notice, in English, passes for an answer.
const limitTurns = createMiddleware({
  name: "LimitTurns",
  afterModel: {
    canJumpTo: ["end"],
    // Only the turns of this question: the conversation keeps those of the earlier ones (B-06).
    hook: ({ messages }) =>
      thisQuestion(messages).filter((message) => AIMessage.isInstance(message)).length >= MAX_TURNS ? { jumpTo: "end" as const } : undefined,
  },
});

// By default, createAgent tells the model about any failure of a tool, and it would answer without searching (B-07).
// What this does not catch ends the question, except invalid arguments: createAgent does tell the model about those.
const onlyRejectionsForTheModel = createMiddleware({
  name: "OnlyRejectionsForTheModel",
  wrapToolCall: async (request, handler) => {
    try {
      return await handler(request);
    } catch (error) {
      if (!(error instanceof ToolRejection)) throw error;
      return new ToolMessage({ content: error.message, tool_call_id: request.toolCall.id!, name: request.toolCall.name, status: "error" });
    }
  },
});

// Only the last questions (B-17), and earlier ones that ended with tool calls and no result answered (B-06, B-07):
// the provider would reject them. Only what is sent: the state keeps it all.
const onlyWhatTheModelReceives = createMiddleware({
  name: "OnlyWhatTheModelReceives",
  wrapModelCall: (request, handler) => handler({ ...request, messages: sentToTheModel(request.messages) }),
});

// The node of the tools in the graph createAgent builds.
const TOOLS_NODE = "tools";

// Its name in the graph createAgent builds. The tests of askAssistant fail if it changes.
const MODEL_NODE = "model_request";

/** What the screen can show before the answer is complete (B-09). */
export type LoopEvent = { type: "text"; text: string } | { type: "tool" } | { type: "restart" };

/** A new question, or the decisions that resume a paused one, by the id of each pause. */
export type LoopInput = { question: string } | { resume: Record<string, WithdrawalDecision> };

/** How it ends: with an answer or an error, or paused until each approval is decided (B-18). */
export type LoopEnd = Result<Answer, AssistantError> | { paused: Approval[] };

/** The loop, telling what happens as it happens. */
export async function* streamAgentLoop(
  input: LoopInput & { threadId: string },
  { model, tools, site, checkpointer, ...resilience }: AssistantDeps,
  signal?: AbortSignal,
): AsyncGenerator<LoopEvent, LoopEnd> {
  const agent = createAgent({
    model,
    tools,
    systemPrompt: instructionsFor(
      site,
      tools.some(({ name }) => name === WITHDRAW_TOOL),
    ),
    middleware: [limitTurns, onlyRejectionsForTheModel, onlyWhatTheModelReceives, resilientModel(resilience)],
    checkpointer,
  });
  let messages: BaseMessage[] = [];
  const paused: Approval[] = [];
  const start = "question" in input ? { messages: [{ role: "user", content: input.question }] } : new Command({ resume: input.resume });
  try {
    const stream = await agent.stream(start, {
      configurable: { thread_id: input.threadId },
      streamMode: ["messages", "updates", "values", "custom"],
      ...(signal && { signal }),
    });
    for await (const [mode, data] of stream) {
      if (mode === "messages") {
        const [part] = data;
        if (AIMessageChunk.isInstance(part) && part.text !== "") yield { type: "text", text: part.text };
      } else if (mode === "custom") {
        if (data === RESTART) yield RESTART;
      } else if (mode === "updates") {
        if ("__interrupt__" in data) paused.push(...(data["__interrupt__"] as unknown as Interrupt<ArticleToWithdraw>[]).map(toApproval));
        // A turn that asks for tools is over: what it said is not part of the answer.
        // Only the node of the model: the middleware nodes may repeat its message.
        const reply: BaseMessage | undefined = data[MODEL_NODE]?.messages?.at(-1);
        const asked = reply !== undefined && AIMessage.isInstance(reply) && (reply.tool_calls ?? []).length > 0;
        if (asked) yield { type: "tool" };
      } else {
        messages = data.messages;
      }
    }
  } catch (error) {
    const cause = MiddlewareError.isInstance(error) ? error.cause : error;
    if (cause instanceof SearchUnavailable) return err({ type: "UNAVAILABLE", message: cause.message });
    if (cause instanceof WithdrawalConflict) {
      // As the result of its call: otherwise the pause would stay pending, and the next question would see it rejected.
      const result = new ToolMessage({ content: cause.message, tool_call_id: cause.toolCallId, name: WITHDRAW_TOOL, status: "error" });
      await agent.graph.updateState({ configurable: { thread_id: input.threadId } }, { messages: [result] }, TOOLS_NODE);
      return err({ type: "VERSION_CONFLICT", message: cause.message });
    }
    throw cause;
  }
  if (paused.length > 0) return { paused };
  return outcomeOf(messages.at(-1) as AIMessage, sourcesOf(messages));
}

/** Only what the screen shows: the version stays on the server (B-20). */
function toApproval({ id, value }: Interrupt<ArticleToWithdraw>): Approval {
  const { articleId, title, rulebook, subdivision } = value!;
  return { id: id!, articleId, title, rulebook, subdivision };
}

/** The approvals a conversation is paused at, with what was shown of each one. None if it is not paused. */
export async function pendingApprovals(checkpointer: BaseCheckpointSaver, threadId: string): Promise<{ id: string; article: ArticleToWithdraw }[]> {
  const saved = await checkpointer.getTuple({ configurable: { thread_id: threadId } });
  return (saved?.pendingWrites ?? [])
    .filter(([, channel]) => channel === "__interrupt__")
    .flatMap(([, , value]) => value as Interrupt<ArticleToWithdraw>[])
    .map(({ id, value }) => ({ id: id!, article: value! }));
}

export const createAgentLoop: AssistantLoop = async (cmd, deps) => {
  const loop = streamAgentLoop(cmd, deps);
  for (;;) {
    const step = await loop.next();
    if (!step.done) continue;
    // Without withdraw_article, which only the screen offers, it never pauses.
    if ("paused" in step.value) throw new Error("createAgentLoop no admite aprobaciones");
    return step.value;
  }
};
