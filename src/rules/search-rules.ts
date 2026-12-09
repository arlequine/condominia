// Use case: find the fragments of the rules that answer a question (spec HU-12, R-07 to R-10).
import { textLength } from "../catalog/normalize.ts";
import { err, ok } from "../catalog/types.ts";
import type { Result } from "../catalog/types.ts";
import { cleanBody } from "./clean-text.ts";
import { MAX_MATCHES, MAX_QUESTION_LENGTH, MIN_SIMILARITY } from "./limits.ts";
import { messages } from "./messages.ts";
import type { Embedder, RuleSearch } from "./ports.ts";
import type { RuleMatch } from "./types.ts";

export type SearchRulesError = { type: "EMPTY_QUESTION" | "QUESTION_TOO_LONG" | "UNAVAILABLE"; message: string };

/** Whoever asks is whoever the repository acts for: it only finds what they can see (R-07). */
export async function searchRules(
  cmd: { question: string },
  deps: { repo: RuleSearch; embedder: Embedder },
): Promise<Result<RuleMatch[], SearchRulesError>> {
  // Before calling the provider: each call costs (R-09).
  const question = cleanBody(cmd.question);
  if (question === "") return err({ type: "EMPTY_QUESTION", message: messages.emptyQuestion() });
  if (textLength(question) > MAX_QUESTION_LENGTH) return err({ type: "QUESTION_TOO_LONG", message: messages.questionTooLong() });

  const embeddings = await deps.embedder.embed([question], "query");
  if (!embeddings.ok) return err({ type: "UNAVAILABLE", message: messages.searchUnavailable() });
  return ok(await deps.repo.findClosest(embeddings.value[0]!, { minSimilarity: MIN_SIMILARITY, limit: MAX_MATCHES }));
}
