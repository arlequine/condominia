// What editing and withdrawing an article share: it exists for whoever changes it and is still as they read it.
import { err, ok } from "../catalog/types.ts";
import type { Actor, Result } from "../catalog/types.ts";
import { manages } from "./manages.ts";
import { messages } from "./messages.ts";
import type { RuleArticleRepository } from "./ports.ts";
import type { RuleArticle, RuleArticleId } from "./types.ts";

export type ManagedArticleError = { type: "ARTICLE_NOT_FOUND" | "VERSION_CONFLICT"; message: string };

const notFound = (): ManagedArticleError => ({ type: "ARTICLE_NOT_FOUND", message: messages.articleNotFound() });
const conflict = (): ManagedArticleError => ({ type: "VERSION_CONFLICT", message: messages.versionConflict() });

export async function findManagedArticle(
  cmd: { actor: Actor; articleId: RuleArticleId; version: number },
  repo: RuleArticleRepository,
): Promise<Result<RuleArticle, ManagedArticleError>> {
  const article = await repo.findArticle(cmd.articleId);
  // Existence and scope look the same from outside, so the version comes after (R-02).
  if (article === null || !(await manages(cmd.actor, article.subdivisionId, repo))) return err(notFound());
  return article.version === cmd.version ? ok(article) : err(conflict());
}

/** Someone changed the article just before it was saved: to withdraw it, or to edit it? (R-17, R-18) */
export async function changeConflict(id: RuleArticleId, repo: RuleArticleRepository): Promise<ManagedArticleError> {
  return (await repo.findArticle(id)) === null ? notFound() : conflict();
}
