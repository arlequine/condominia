// The loop of the assistant, built by hand as a graph (specs/asistente-reglamento.md, B-04 to B-07).
import { SystemMessage, ToolMessage } from "@langchain/core/messages";
import type { AIMessage } from "@langchain/core/messages";
import type { ToolCall } from "@langchain/core/messages/tool";
import type { RunnableConfig } from "@langchain/core/runnables";
import { ToolInputParsingException } from "@langchain/core/tools";
import { Annotation, END, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { err, ok } from "../catalog/types.ts";
import type { RuleMatch } from "../rules/types.ts";
import { INSTRUCTIONS } from "./instructions.ts";
import { MAX_TURNS } from "./limits.ts";
import { messages } from "./messages.ts";
import { SearchUnavailable, ToolRejection } from "./tool-errors.ts";
import type { AssistantDeps, AssistantError, AssistantLoop, RuleSource } from "./types.ts";

// A node returns only what changes, and the reducer of each field says how it joins what was there.
const State = Annotation.Root({
  ...MessagesAnnotation.spec, // its reducer appends
  turns: Annotation<number>({ reducer: (total, more) => total + more, default: () => 0 }),
  sources: Annotation<RuleSource[]>({ reducer: withoutRepeats, default: () => [] }),
  error: Annotation<AssistantError | null>({ reducer: (_, error) => error, default: () => null }),
});
type State = typeof State.State;

function buildGraph({ model, tools }: AssistantDeps) {
  const modelWithTools = model.bindTools!(tools);

  async function callModel(state: State, config: RunnableConfig) {
    const reply = await modelWithTools.invoke([new SystemMessage(INSTRUCTIONS), ...state.messages], config);
    return { messages: [reply], turns: 1 };
  }

  async function runTool(call: ToolCall, config: RunnableConfig): Promise<ToolMessage> {
    try {
      const tool = tools.find(({ name }) => name === call.name);
      if (tool === undefined) throw new ToolRejection(`La herramienta ${call.name} no existe`);
      return await tool.invoke({ ...call, type: "tool_call" }, config);
    } catch (error) {
      // Any other failure is not for the model to know.
      if (!(error instanceof ToolRejection || error instanceof ToolInputParsingException)) throw error;
      return new ToolMessage({ content: error.message, tool_call_id: call.id!, name: call.name, status: "error" });
    }
  }

  async function runTools(state: State, config: RunnableConfig) {
    try {
      const results = await Promise.all(requestedTools(state).map((call) => runTool(call, config)));
      return { messages: results, sources: results.flatMap((result) => (result.artifact ?? []) as RuleMatch[]) };
    } catch (error) {
      if (!(error instanceof SearchUnavailable)) throw error;
      return { error: { type: "UNAVAILABLE" as const, message: error.message } };
    }
  }

  return new StateGraph(State)
    .addNode("model", callModel)
    .addNode("tools", runTools)
    .addEdge(START, "model")
    .addConditionalEdges("model", (state) => (requestedTools(state).length > 0 && state.turns < MAX_TURNS ? "tools" : END), ["tools", END])
    .addConditionalEdges("tools", (state) => (state.error === null ? "model" : END), ["model", END])
    .compile();
}

export const stateGraphLoop: AssistantLoop = async ({ question }, deps) => {
  const state = await buildGraph(deps).invoke({ messages: [{ role: "user", content: question }] });
  if (state.error !== null) return err(state.error);
  const reply = lastReply(state);
  // It still wanted tools when its turns ran out, or asked for them in a way that cannot be read (B-06).
  const unfinished = requestedTools(state).length > 0 || (reply.invalid_tool_calls ?? []).length > 0;
  if (unfinished || reply.text.trim() === "") return err({ type: "NO_ANSWER", message: messages.noAnswer() });
  return ok({ text: reply.text, sources: state.sources });
};

function lastReply(state: Pick<State, "messages">): AIMessage {
  return state.messages.at(-1) as AIMessage;
}

function requestedTools(state: Pick<State, "messages">): ToolCall[] {
  return lastReply(state).tool_calls ?? [];
}

function withoutRepeats(known: RuleSource[], found: RuleSource[]): RuleSource[] {
  const byArticle = new Map(known.map((source) => [source.articleId, source]));
  for (const { articleId, title, rulebook, subdivision } of found) byArticle.set(articleId, { articleId, title, rulebook, subdivision });
  return [...byArticle.values()];
}
