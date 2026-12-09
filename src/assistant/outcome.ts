// What a loop gives back, whichever way it is built (specs/asistente-reglamento.md, B-06 and B-10).
import type { AIMessage } from "@langchain/core/messages";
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
