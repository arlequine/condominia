// What the model receives of a conversation (specs/asistente-reglamento.md, B-06, B-07, B-17 and B-25).
// Only what is sent: the conversation keeps what happened, and the screen shows all of it.
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { MAX_QUESTIONS_SENT } from "./limits.ts";
import { messages } from "./messages.ts";
import { hidePersonalData } from "./personal-data.ts";
import { WITHDRAW_TOOL } from "./withdraw-article-tool.ts";

/** The last questions, each one whole: with all its turns and results. Never a summary (ADR-0019). */
export function recentQuestions(messages: BaseMessage[], count = MAX_QUESTIONS_SENT): BaseMessage[] {
  const asked = messages.flatMap((message, i) => (HumanMessage.isInstance(message) ? [i] : []));
  // It cuts where a question starts, so a tool call is never sent without its result.
  return asked.length <= count ? messages : messages.slice(asked[asked.length - count]);
}

/** Everything the model receives of the conversation. */
export function sentToTheModel(messages: BaseMessage[]): BaseMessage[] {
  return withToolResults(recentQuestions(messages)).map(withoutPersonalData);
}

/** Only in what the person wrote: an article may have the phone of the administration (B-25). */
function withoutPersonalData(message: BaseMessage): BaseMessage {
  return HumanMessage.isInstance(message) ? new HumanMessage(hidePersonalData(message.text)) : message;
}

const NOT_RUN = "Sin resultado: la pregunta terminó antes de ejecutar esta herramienta.";

/** A withdrawal without a result was never approved: another question left it behind (B-18). */
const notRun = (tool: string) => (tool === WITHDRAW_TOOL ? messages.withdrawalRejected() : NOT_RUN);

/**
 * Every tool call followed right away by its result, as providers require. A question that ended early (its turns
 * ran out, a search was unavailable) keeps its last calls without one, and the conversation would never answer again.
 * Only what the model sees: the conversation keeps what happened.
 */
export function withToolResults(history: BaseMessage[]): BaseMessage[] {
  const sent: BaseMessage[] = [];
  let i = 0;
  while (i < history.length) {
    const message = history[i++]!;
    sent.push(message);
    if (!AIMessage.isInstance(message)) continue;
    const answered = new Set<string>();
    while (i < history.length && ToolMessage.isInstance(history[i])) {
      const result = history[i++] as ToolMessage;
      answered.add(result.tool_call_id);
      sent.push(result);
    }
    for (const call of message.tool_calls ?? []) {
      if (!answered.has(call.id!)) sent.push(new ToolMessage({ content: notRun(call.name), tool_call_id: call.id!, name: call.name, status: "error" }));
    }
  }
  return sent;
}
