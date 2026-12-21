// What withdraw_article needs, against Postgres (specs/asistente-reglamento.md, B-19 and B-20). Always through asUser.
import { randomUUID } from "node:crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import type { Actor, AuditEntryId } from "../../catalog/types.ts";
import { isUuid } from "../../postgres/database.ts";
import type { Transact } from "../../postgres/database.ts";
import { ruleArticles, rulebooks, subdivisions } from "../../postgres/schema.ts";
import { PostgresRules } from "../../rules/postgres/postgres-rules.ts";
import type { RuleArticleId } from "../../rules/types.ts";
import { withdrawArticle } from "../../rules/withdraw-article.ts";
import type { WithdrawDeps } from "../withdraw-article-tool.ts";

/** `transact` already acts for `actor`: RLS, and then withdrawArticle, decide what it manages. */
export function postgresWithdraw(actor: Actor, transact: Transact): WithdrawDeps {
  const repo = new PostgresRules(transact);
  return {
    async describe(articleId) {
      if (!isUuid(articleId)) return null;
      return transact(async (db) => {
        // What the approval shows comes from here, never from the model (B-19).
        const [article] = await db
          .select({
            articleId: ruleArticles.id,
            title: ruleArticles.title,
            rulebook: rulebooks.name,
            subdivision: subdivisions.name,
            version: ruleArticles.version,
          })
          .from(ruleArticles)
          .innerJoin(rulebooks, eq(rulebooks.id, ruleArticles.rulebookId))
          .innerJoin(subdivisions, eq(subdivisions.id, ruleArticles.subdivisionId))
          .where(
            and(
              eq(ruleArticles.id, articleId as RuleArticleId),
              ne(ruleArticles.status, "withdrawn"),
              sql`${ruleArticles.subdivisionId} in (select private.managed_subdivisions())`,
            ),
          );
        return article ?? null;
      });
    },
    withdraw: ({ articleId, version }) =>
      withdrawArticle(
        { actor, articleId: articleId as RuleArticleId, version },
        { repo, ids: { newAuditEntryId: () => randomUUID() as string as AuditEntryId }, clock: { now: () => new Date() } },
      ),
  };
}
