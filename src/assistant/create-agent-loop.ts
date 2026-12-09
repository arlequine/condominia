// The loop of the assistant with LangChain's createAgent, which builds the graph (specs/asistente-reglamento.md, B-04 to B-07).
import { AIMessage, createAgent, createMiddleware, MiddlewareError, ToolMessage } from "langchain";
import { err } from "../catalog/types.ts";
import type { RuleMatch } from "../rules/types.ts";
import { instructionsFor } from "./instructions.ts";
import { MAX_TURNS } from "./limits.ts";
import { outcomeOf, uniqueSources } from "./outcome.ts";
import { SearchUnavailable, ToolRejection } from "./tool-errors.ts";
import type { AssistantLoop } from "./types.ts";

// Not modelCallLimitMiddleware: it runs the tools of the last turn, and its notice, in English, passes for an answer.
const limitTurns = createMiddleware({
  name: "LimitTurns",
  afterModel: {
    canJumpTo: ["end"],
    hook: ({ messages }) => (messages.filter((message) => AIMessage.isInstance(message)).length >= MAX_TURNS ? { jumpTo: "end" as const } : undefined),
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

export const createAgentLoop: AssistantLoop = async ({ question }, { model, tools, site }) => {
  const agent = createAgent({ model, tools, systemPrompt: instructionsFor(site), middleware: [limitTurns, onlyRejectionsForTheModel] });
  try {
    const { messages } = await agent.invoke({ messages: [{ role: "user", content: question }] });
    const found = messages.flatMap((message) => (ToolMessage.isInstance(message) ? ((message.artifact ?? []) as RuleMatch[]) : []));
    return outcomeOf(messages.at(-1) as AIMessage, uniqueSources(found));
  } catch (error) {
    const cause = MiddlewareError.isInstance(error) ? error.cause : error;
    if (!(cause instanceof SearchUnavailable)) throw cause;
    return err({ type: "UNAVAILABLE", message: cause.message });
  }
};
