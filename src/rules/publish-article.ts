// Use case: publish an article in a rulebook (spec HU-12 §5).
import { normalizeName } from "../catalog/normalize.ts";
import { err, ok } from "../catalog/types.ts";
import type { Actor, Result } from "../catalog/types.ts";
import { parseArticleText } from "./article-text.ts";
import type { ArticleTextError } from "./article-text.ts";
import { manages } from "./manages.ts";
import { messages } from "./messages.ts";
import type { PublishArticleDeps } from "./ports.ts";
import type { RuleArticle, RulebookId } from "./types.ts";

export interface PublishArticleCommand {
  actor: Actor;
  rulebookId: RulebookId;
  title: string;
  body: string;
}

export type PublishArticleError = ArticleTextError | { type: "FORBIDDEN" | "RULEBOOK_NOT_FOUND" | "ALREADY_EXISTS"; message: string };

export async function publishArticle(
  cmd: PublishArticleCommand,
  deps: PublishArticleDeps,
): Promise<Result<RuleArticle, PublishArticleError>> {
  // 1. Role (R-02), no lookups.
  if (cmd.actor.role !== "admin") return err({ type: "FORBIDDEN", message: messages.forbidden() });

  // 2. Shape (R-01), no lookups.
  const text = parseArticleText(cmd);
  if (!text.ok) return text;
  const { title, body } = text.value;

  // 3. Existence and scope look the same from outside (R-02).
  const rulebook = await deps.repo.findRulebook(cmd.rulebookId);
  if (rulebook === null || !(await manages(cmd.actor, rulebook.subdivisionId, deps.repo))) {
    return err({ type: "RULEBOOK_NOT_FOUND", message: messages.rulebookNotFound() });
  }

  // 4. Unique title (R-01) and atomic save with its audit entry (R-03). The repository is who knows for sure.
  const article: RuleArticle = {
    id: deps.ids.newRuleArticleId(),
    rulebookId: rulebook.id,
    subdivisionId: rulebook.subdivisionId,
    title,
    normalizedTitle: normalizeName(title),
    body,
    version: 1,
    status: "pending",
  };
  const saved = await deps.repo.save(article, {
    id: deps.ids.newAuditEntryId(),
    actorId: cmd.actor.id,
    occurredAt: deps.clock.now(),
    action: "RULE_ARTICLE_PUBLISHED",
    subdivisionId: article.subdivisionId,
    title,
  });
  if (saved.ok) return ok(article);
  const existing = await deps.repo.findByNormalizedTitle(article.rulebookId, article.normalizedTitle);
  return err({ type: "ALREADY_EXISTS", message: messages.articleAlreadyExists(existing?.title ?? title) });
}
