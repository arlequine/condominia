// The loop of the assistant, built by hand as a graph (specs/asistente-reglamento.md, B-04 to B-07).
import { SystemMessage, ToolMessage } from "@langchain/core/messages";
import { AIMessage } from "@langchain/core/messages";
import type { ToolCall } from "@langchain/core/messages/tool";
import type { RunnableConfig } from "@langchain/core/runnables";
import { ToolInputParsingException } from "@langchain/core/tools";
import { Annotation, END, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { err } from "../catalog/types.ts";
import { withToolResults } from "./history.ts";
import { instructionsFor } from "./instructions.ts";
import { MAX_TURNS } from "./limits.ts";
import { outcomeOf, sourcesOf, thisQuestion } from "./outcome.ts";
import { SearchUnavailable, ToolRejection } from "./tool-errors.ts";
import type { AssistantDeps, AssistantError, AssistantLoop } from "./types.ts";

// A node returns only what changes, and the reducer of each field says how it joins what was there.
// The checkpointer keeps the whole state between questions: what belongs to one question only (its turns and
// its sources) is read from its messages, and the error starts empty in every question.
const State = Annotation.Root({
  ...MessagesAnnotation.spec, // its reducer appends
  error: Annotation<AssistantError | null>({ reducer: (_, error) => error, default: () => null }),
});
type State = typeof State.State;

function buildGraph({ model, tools, site, checkpointer }: AssistantDeps) {
  const modelWithTools = model.bindTools!(tools);

  async function callModel(state: State, config: RunnableConfig) {
    const reply = await modelWithTools.invoke([new SystemMessage(instructionsFor(site)), ...withToolResults(state.messages)], config);
    return { messages: [reply] };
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
      return { messages: results };
    } catch (error) {
      if (!(error instanceof SearchUnavailable)) throw error;
      return { error: { type: "UNAVAILABLE" as const, message: error.message } };
    }
  }

  return new StateGraph(State)
    .addNode("model", callModel)
    .addNode("tools", runTools)
    .addEdge(START, "model")
    .addConditionalEdges("model", (state) => (requestedTools(state).length > 0 && turnsOf(state) < MAX_TURNS ? "tools" : END), ["tools", END])
    .addConditionalEdges("tools", (state) => (state.error === null ? "model" : END), ["model", END])
    .compile({ checkpointer });
}

export const stateGraphLoop: AssistantLoop = async ({ question, threadId }, deps) => {
  const state = await buildGraph(deps).invoke({ messages: [{ role: "user", content: question }], error: null }, { configurable: { thread_id: threadId } });
  if (state.error !== null) return err(state.error);
  return outcomeOf(lastReply(state), sourcesOf(state.messages));
};

/** Only those of this question (B-06). */
function turnsOf(state: Pick<State, "messages">): number {
  return thisQuestion(state.messages).filter((message) => AIMessage.isInstance(message)).length;
}

function lastReply(state: Pick<State, "messages">): AIMessage {
  return state.messages.at(-1) as AIMessage;
}

function requestedTools(state: Pick<State, "messages">): ToolCall[] {
  return lastReply(state).tool_calls ?? [];
}
