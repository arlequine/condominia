// Withdrawing an article as a tool of the model, only once whoever asks approves it (specs/asistente-reglamento.md, B-18 to B-20).
import "./async-context.ts";
import { tool } from "@langchain/core/tools";
import type { ToolRuntime } from "@langchain/core/tools";
import { interrupt } from "@langchain/langgraph";
import { z } from "zod";
import type { Result } from "../catalog/types.ts";
import { messages as rulesMessages } from "../rules/messages.ts";
import type { WithdrawArticleError } from "../rules/withdraw-article.ts";
import { messages } from "./messages.ts";
import { ToolRejection, WithdrawalConflict } from "./tool-errors.ts";

/** What the approval shows, as the database has it (B-19), and the version that was shown (B-20). */
export interface ArticleToWithdraw {
  articleId: string;
  title: string;
  rulebook: string;
  subdivision: string;
  version: number;
}

/** What the person decided, with the version the server kept when it paused: never one from the browser (B-20). */
export interface WithdrawalDecision {
  approve: boolean;
  version: number;
}

export interface WithdrawDeps {
  /** Only one in force, of a subdivision that whoever asks manages; null otherwise (B-19). */
  describe(articleId: string): Promise<ArticleToWithdraw | null>;
  /** HU-12 R-18, for whoever asks: it checks again what it manages and the version (B-20). */
  withdraw(cmd: { articleId: string; version: number }): Promise<Result<void, WithdrawArticleError>>;
}

export const WITHDRAW_TOOL = "withdraw_article";

export function withdrawArticleTool(deps: WithdrawDeps) {
  return tool(
    async ({ articleId }, runtime): Promise<string> => {
      // What createAgent runs it with: the call it answers.
      const { toolCallId } = runtime as ToolRuntime;
      // LangGraph runs this again from the start when it resumes: before the pause, only reads.
      const article = await deps.describe(articleId);
      if (article === null) throw new ToolRejection(rulesMessages.articleNotFound());
      const decision = interrupt<ArticleToWithdraw, WithdrawalDecision>(article);
      if (!decision.approve) return messages.withdrawalRejected();
      const result = await deps.withdraw({ articleId, version: decision.version });
      if (result.ok) return `Se retiró el artículo ${article.title}.`;
      if (result.error.type === "VERSION_CONFLICT") throw new WithdrawalConflict(result.error.message, toolCallId);
      throw new ToolRejection(result.error.message);
    },
    {
      name: WITHDRAW_TOOL,
      description:
        "Retira un artículo del reglamento: deja de estar vigente y de aparecer en las búsquedas. Antes de retirarlo, la administración lo aprueba en la pantalla. Usa el id de un artículo que devolvió una búsqueda.",
      // Any other argument is dropped.
      schema: z.object({ articleId: z.string().describe("El id del artículo, tal como lo devolvió la búsqueda.") }),
    },
  );
}
