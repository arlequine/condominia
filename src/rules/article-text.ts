// The title and text of an article, whether it is published or edited (R-01).
import { textLength } from "../catalog/normalize.ts";
import { err, ok } from "../catalog/types.ts";
import type { Result } from "../catalog/types.ts";
import { cleanBody, cleanTitle } from "./clean-text.ts";
import { MAX_BODY_LENGTH, MAX_TITLE_LENGTH } from "./limits.ts";
import { messages } from "./messages.ts";

export type ArticleTextError = { type: "EMPTY_TITLE" | "TITLE_TOO_LONG" | "EMPTY_BODY" | "BODY_TOO_LONG"; message: string };

export function parseArticleText(raw: { title: string; body: string }): Result<{ title: string; body: string }, ArticleTextError> {
  const title = cleanTitle(raw.title);
  if (title === "") return err({ type: "EMPTY_TITLE", message: messages.emptyTitle() });
  if (textLength(title) > MAX_TITLE_LENGTH) return err({ type: "TITLE_TOO_LONG", message: messages.titleTooLong() });
  const body = cleanBody(raw.body);
  if (body === "") return err({ type: "EMPTY_BODY", message: messages.emptyBody() });
  if (textLength(body) > MAX_BODY_LENGTH) return err({ type: "BODY_TOO_LONG", message: messages.bodyTooLong() });
  return ok({ title, body });
}
