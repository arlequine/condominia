// The way to publish or edit an article: it becomes searchable without anyone asking for it (spec HU-12, R-04).
import type { Actor, Result } from "../catalog/types.ts";
import { editArticle } from "./edit-article.ts";
import type { EditArticleCommand, EditArticleError } from "./edit-article.ts";
import { indexPendingArticles } from "./index-pending-articles.ts";
import type { ChangeArticleDeps, IndexDeps, PublishArticleDeps } from "./ports.ts";
import { publishArticle } from "./publish-article.ts";
import type { PublishArticleCommand, PublishArticleError } from "./publish-article.ts";
import type { RuleArticle } from "./types.ts";

type ReportError = { reportError?: (error: unknown) => void };

export async function publishAndIndex(
  cmd: PublishArticleCommand,
  deps: PublishArticleDeps & IndexDeps & ReportError,
): Promise<Result<RuleArticle, PublishArticleError>> {
  return indexAfter(await publishArticle(cmd, deps), cmd, deps);
}

export async function editAndIndex(
  cmd: EditArticleCommand,
  deps: ChangeArticleDeps & IndexDeps & ReportError,
): Promise<Result<RuleArticle, EditArticleError>> {
  return indexAfter(await editArticle(cmd, deps), cmd, deps);
}

async function indexAfter<E>(saved: Result<RuleArticle, E>, cmd: { actor: Actor }, deps: IndexDeps & ReportError): Promise<Result<RuleArticle, E>> {
  // The article is already saved: whatever goes wrong now must not look like it was not.
  if (saved.ok) await indexPendingArticles(cmd, deps).catch(deps.reportError ?? console.error);
  return saved;
}
