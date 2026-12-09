// Use case: an article is no longer in force (spec HU-12, R-18). It is not deleted.
import { err, ok } from "../catalog/types.ts";
import type { Actor, Result } from "../catalog/types.ts";
import { changeConflict, findManagedArticle } from "./managed-article.ts";
import type { ManagedArticleError } from "./managed-article.ts";
import { messages } from "./messages.ts";
import type { ChangeArticleDeps } from "./ports.ts";
import type { RuleArticleId } from "./types.ts";

export interface WithdrawArticleCommand {
  actor: Actor;
  articleId: RuleArticleId;
  version: number; // the one that was read (R-17)
}

export type WithdrawArticleError = ManagedArticleError | { type: "FORBIDDEN"; message: string };

export async function withdrawArticle(cmd: WithdrawArticleCommand, deps: ChangeArticleDeps): Promise<Result<void, WithdrawArticleError>> {
  if (cmd.actor.role !== "admin") return err({ type: "FORBIDDEN", message: messages.forbidden() });
  const found = await findManagedArticle(cmd, deps.repo);
  if (!found.ok) return found;
  const { id, version, subdivisionId, title } = found.value;
  const saved = await deps.repo.saveWithdrawal(id, version, {
    id: deps.ids.newAuditEntryId(),
    actorId: cmd.actor.id,
    occurredAt: deps.clock.now(),
    action: "RULE_ARTICLE_WITHDRAWN",
    subdivisionId,
    title,
  });
  return saved.ok ? ok(undefined) : err(await changeConflict(id, deps.repo));
}
