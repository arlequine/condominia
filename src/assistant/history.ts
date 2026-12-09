// What the model receives of a conversation (specs/asistente-reglamento.md, B-06, B-07 and B-17).
// Only what is sent: the conversation keeps what happened, and the screen shows all of it.
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { MAX_QUESTIONS_SENT } from "./limits.ts";

/** The last questions, each one whole: with all its turns and results. Never a summary (ADR-0019). */
export function recentQuestions(messages: BaseMessage[], count = MAX_QUESTIONS_SENT): BaseMessage[] {
  const asked = messages.flatMap((message, i) => (HumanMessage.isInstance(message) ? [i] : []));
  // It cuts where a question starts, so a tool call is never sent without its result.
  return asked.length <= count ? messages : messages.slice(asked[asked.length - count]);
}

/** Everything the model receives of the conversation. */
export function sentToTheModel(messages: BaseMessage[]): BaseMessage[] {
  return withToolResults(recentQuestions(messages));
}

const NOT_RUN = "Sin resultado: la pregunta terminó antes de ejecutar esta herramienta.";

/**
 * Every tool call followed right away by its result, as providers require. A question that ended early (its turns
 * ran out, a search was unavailable) keeps its last calls without one, and the conversation would never answer again.
 * Only what the model sees: the conversation keeps what happened.
 */
export function withToolResults(messages: BaseMessage[]): BaseMessage[] {
  const sent: BaseMessage[] = [];
  let i = 0;
  while (i < messages.length) {
    const message = messages[i++]!;
    sent.push(message);
    if (!AIMessage.isInstance(message)) continue;
    const answered = new Set<string>();
    while (i < messages.length && ToolMessage.isInstance(messages[i])) {
      const result = messages[i++] as ToolMessage;
      answered.add(result.tool_call_id);
      sent.push(result);
    }
    for (const call of message.tool_calls ?? []) {
      if (!answered.has(call.id!)) sent.push(new ToolMessage({ content: NOT_RUN, tool_call_id: call.id!, name: call.name, status: "error" }));
    }
  }
  return sent;
}
