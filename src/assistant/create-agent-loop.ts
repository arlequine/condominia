// The loop of the assistant with LangChain's createAgent, which builds the graph (specs/asistente-reglamento.md, B-04 to B-07).
import { AIMessage, AIMessageChunk, createAgent, createMiddleware, MiddlewareError, ToolMessage } from "langchain";
import type { BaseMessage } from "langchain";
import { err } from "../catalog/types.ts";
import type { Result } from "../catalog/types.ts";
import { sentToTheModel } from "./history.ts";
import { instructionsFor } from "./instructions.ts";
import { MAX_TURNS } from "./limits.ts";
import { outcomeOf, sourcesOf, thisQuestion } from "./outcome.ts";
import { SearchUnavailable, ToolRejection } from "./tool-errors.ts";
import type { Answer, AssistantDeps, AssistantError, AssistantLoop } from "./types.ts";

// Not modelCallLimitMiddleware: it runs the tools of the last turn, and its notice, in English, passes for an answer.
const limitTurns = createMiddleware({
  name: "LimitTurns",
  afterModel: {
    canJumpTo: ["end"],
    // Only the turns of this question: the conversation keeps those of the earlier ones (B-06).
    hook: ({ messages }) => (thisQuestion(messages).filter((message) => AIMessage.isInstance(message)).length >= MAX_TURNS ? { jumpTo: "end" as const } : undefined),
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

// Its name in the graph createAgent builds. The tests of askAssistant fail if it changes.
const MODEL_NODE = "model_request";

/** What the screen can show before the answer is complete (B-09). */
export type LoopEvent = { type: "text"; text: string } | { type: "tool" };

/** The loop, telling what happens as it happens. It ends with the same result as createAgentLoop. */
export async function* streamAgentLoop(
  { question, threadId }: { question: string; threadId: string },
  { model, tools, site, checkpointer }: AssistantDeps,
  signal?: AbortSignal,
): AsyncGenerator<LoopEvent, Result<Answer, AssistantError>> {
  const agent = createAgent({ model, tools, systemPrompt: instructionsFor(site), middleware: [limitTurns, onlyRejectionsForTheModel, onlyWhatTheModelReceives], checkpointer });
  let messages: BaseMessage[] = [];
  try {
    const stream = await agent.stream({ messages: [{ role: "user", content: question }] }, { configurable: { thread_id: threadId }, streamMode: ["messages", "updates", "values"], ...(signal && { signal }) });
    for await (const [mode, data] of stream) {
      if (mode === "messages") {
        const [part] = data;
        if (AIMessageChunk.isInstance(part) && part.text !== "") yield { type: "text", text: part.text };
      } else if (mode === "updates") {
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
    if (!(cause instanceof SearchUnavailable)) throw cause;
    return err({ type: "UNAVAILABLE", message: cause.message });
  }
  return outcomeOf(messages.at(-1) as AIMessage, sourcesOf(messages));
}

export const createAgentLoop: AssistantLoop = async (cmd, deps) => {
  const loop = streamAgentLoop(cmd, deps);
  for (;;) {
    const step = await loop.next();
    if (step.done) return step.value;
  }
};
