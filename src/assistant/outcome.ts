// What a loop gives back, whichever way it is built (specs/asistente-reglamento.md, B-06 and B-10).
import { HumanMessage, ToolMessage } from "@langchain/core/messages";
import type { AIMessage, BaseMessage } from "@langchain/core/messages";
import type { RuleMatch } from "../rules/types.ts";
import { err, ok } from "../catalog/types.ts";
import type { Result } from "../catalog/types.ts";
import { messages } from "./messages.ts";
import type { Answer, AssistantError, RuleSource } from "./types.ts";

export function outcomeOf(reply: AIMessage, sources: RuleSource[]): Result<Answer, AssistantError> {
  // It still wanted tools when its turns ran out, or asked for them in a way that cannot be read.
  const unfinished = (reply.tool_calls ?? []).length > 0 || (reply.invalid_tool_calls ?? []).length > 0;
  if (unfinished || reply.text.trim() === "") return err({ type: "NO_ANSWER", message: messages.noAnswer() });
  return ok({ text: reply.text, sources });
}

/** One per article, in the order they were found, and without the rest of each match. */
export function uniqueSources(found: RuleSource[]): RuleSource[] {
  const byArticle = new Map(found.map(({ articleId, title, rulebook, subdivision }) => [articleId, { articleId, title, rulebook, subdivision }]));
  return [...byArticle.values()];
}

/** What happened since the question being answered: the conversation keeps the earlier ones (B-06, B-10). */
export function thisQuestion(messages: BaseMessage[]): BaseMessage[] {
  const asked = messages.findLastIndex((message) => HumanMessage.isInstance(message));
  return messages.slice(asked + 1);
}

/** The articles the searches of this question found (B-10). */
export function sourcesOf(messages: BaseMessage[]): RuleSource[] {
  return uniqueSources(thisQuestion(messages).flatMap((message) => (ToolMessage.isInstance(message) ? ((message.artifact ?? []) as RuleMatch[]) : [])));
}
