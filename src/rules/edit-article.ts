// Use case: change the title or the text of an article (spec HU-12, R-16 and R-17).
import { normalizeName } from "../catalog/normalize.ts";
import { err, ok } from "../catalog/types.ts";
import type { Actor, Result } from "../catalog/types.ts";
import { parseArticleText } from "./article-text.ts";
import type { ArticleTextError } from "./article-text.ts";
import { changeConflict, findManagedArticle } from "./managed-article.ts";
import type { ManagedArticleError } from "./managed-article.ts";
import { messages } from "./messages.ts";
import type { ChangeArticleDeps } from "./ports.ts";
import type { RuleArticle, RuleArticleId } from "./types.ts";

export interface EditArticleCommand {
  actor: Actor;
  articleId: RuleArticleId;
  /** The one that was read: if it is no longer the current one, someone else changed it (R-17). */
  version: number;
  title: string;
  body: string;
}

export type EditArticleError = ArticleTextError | ManagedArticleError | { type: "FORBIDDEN" | "ALREADY_EXISTS"; message: string };

export async function editArticle(cmd: EditArticleCommand, deps: ChangeArticleDeps): Promise<Result<RuleArticle, EditArticleError>> {
  // 1. Role (R-02) and shape (R-01), no lookups.
  if (cmd.actor.role !== "admin") return err({ type: "FORBIDDEN", message: messages.forbidden() });
  const text = parseArticleText(cmd);
  if (!text.ok) return text;
  const { title, body } = text.value;

  // 2. Existence, scope and version.
  const found = await findManagedArticle(cmd, deps.repo);
  if (!found.ok) return found;
  const article = found.value;

  // 3. With nothing to change, it must not stop being found while it is indexed again (R-16).
  if (title === article.title && body === article.body) return ok(article);

  // 4. Atomic save with its audit entry (R-03). The repository is who knows for sure whether the title or the version hold.
  const edited: RuleArticle = { ...article, title, normalizedTitle: normalizeName(title), body, version: article.version + 1, status: "pending" };
  const saved = await deps.repo.saveEdit(edited, {
    id: deps.ids.newAuditEntryId(),
    actorId: cmd.actor.id,
    occurredAt: deps.clock.now(),
    action: "RULE_ARTICLE_EDITED",
    subdivisionId: edited.subdivisionId,
    title,
  });
  if (saved.ok) return ok(edited);
  if (saved.error.conflict === "version") return err(await changeConflict(article.id, deps.repo));
  const existing = await deps.repo.findByNormalizedTitle(edited.rulebookId, edited.normalizedTitle);
  return err({ type: "ALREADY_EXISTS", message: messages.articleAlreadyExists(existing?.title ?? title) });
}
