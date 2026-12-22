// Types of the assistant (specs/asistente-reglamento.md §5).
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import type { StructuredToolInterface } from "@langchain/core/tools";
import type { BaseCheckpointSaver } from "@langchain/langgraph";
import type { Result } from "../catalog/types.ts";
import type { RuleMatch } from "../rules/types.ts";

export type RuleSource = Pick<RuleMatch, "articleId" | "title" | "rulebook" | "subdivision">;

export interface Answer {
  text: string;
  sources: RuleSource[]; // from the searches, never from the text of the model (B-10)
}

export interface AssistantError {
  type: "NO_ANSWER" | "UNAVAILABLE" | "VERSION_CONFLICT";
  message: string;
}

/** Whether whoever asks can ask about the site, and whether it can be read now (B-02, B-07). */
export type SiteAccess = "none" | "available" | "unavailable";

export interface AssistantDeps {
  model: BaseChatModel;
  fallback?: () => Promise<BaseChatModel>; // answers a turn when the model could not (B-24)
  startTimeoutMs?: number;
  tools: StructuredToolInterface[]; // those of the role of whoever asks (B-02)
  site: SiteAccess;
  checkpointer: BaseCheckpointSaver; // where each conversation is kept (B-14)
}

/** From a question to its answer, continuing its conversation. If the model or the database fail, it rejects. */
export type AssistantLoop = (cmd: { question: string; threadId: string }, deps: AssistantDeps) => Promise<Result<Answer, AssistantError>>;

export type AssistantErrorCode =
  | "EMPTY_QUESTION"
  | "QUESTION_TOO_LONG"
  | "THREAD_NOT_FOUND"
  | "QUESTION_LIMIT"
  | "NOTHING_TO_DECIDE"
  | AssistantError["type"]
  | "ASSISTANT_UNAVAILABLE";

/** What the screen asks before withdrawing an article (B-18, B-19). Its version stays on the server (B-20). */
export interface Approval {
  id: string;
  articleId: string;
  title: string;
  rulebook: string;
  subdivision: string;
}

export type AssistantEvent =
  | { type: "text"; text: string } // a new part of the answer
  | { type: "tool" } // "Consultando…", and what was shown of this turn is withdrawn
  | { type: "restart" } // the turn starts again, and what was shown of it is withdrawn (B-24)
  | { type: "done"; sources: RuleSource[] }
  | { type: "approval"; approvals: Approval[] } // the question pauses until each one is decided
  | { type: "error"; code: AssistantErrorCode; message: string }; // it replaces whatever was shown
