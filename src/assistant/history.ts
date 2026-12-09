// What the model receives of a conversation (specs/asistente-reglamento.md, B-06 and B-07).
import { AIMessage, ToolMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";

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
