// What withdraw_article needs, against Postgres (specs/asistente-reglamento.md, B-19 and B-20). Always through asUser.
import { randomUUID } from "node:crypto";
import type { Actor, AuditEntryId } from "../../catalog/types.ts";
import { isUuid } from "../../postgres/database.ts";
import type { Transact } from "../../postgres/database.ts";
import { PostgresRules } from "../../rules/postgres/postgres-rules.ts";
import type { RuleArticleId } from "../../rules/types.ts";
import { withdrawArticle } from "../../rules/withdraw-article.ts";
import type { ArticleToWithdraw, WithdrawDeps } from "../withdraw-article-tool.ts";

/** `transact` already acts for `actor`: RLS, and then withdrawArticle, decide what it manages. */
export function postgresWithdraw(actor: Actor, transact: Transact): WithdrawDeps {
  const repo = new PostgresRules(transact);
  return {
    async describe(articleId) {
      if (!isUuid(articleId)) return null;
      return transact(async (db) => {
        // What the approval shows comes from here, never from the model (B-19).
        const { rows } = await db.query<ArticleToWithdraw>(
          `select a.id as "articleId", a.title, b.name as rulebook, d.name as subdivision, a.version
           from public.rule_articles a
           join public.rulebooks b on b.id = a.rulebook_id
           join public.subdivisions d on d.id = a.subdivision_id
           where a.id = $1 and a.status <> 'withdrawn' and a.subdivision_id in (select private.managed_subdivisions())`,
          [articleId],
        );
        return rows[0] ?? null;
      });
    },
    withdraw: ({ articleId, version }) =>
      withdrawArticle(
        { actor, articleId: articleId as RuleArticleId, version },
        { repo, ids: { newAuditEntryId: () => randomUUID() as string as AuditEntryId }, clock: { now: () => new Date() } },
      ),
  };
}
