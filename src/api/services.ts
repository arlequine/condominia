// What the API needs from outside. It knows neither who serves it nor where the connections come from: today a Node server
// (src/server/api.ts), later a Cloudflare Worker, where each request opens its own (ADR-0023).
import type { Sessions } from "../access/postgres/sessions.ts";
import type { AskDeps } from "../assistant/ask-assistant.ts";
import type { ConversationDeps } from "../assistant/conversation.ts";
import type { Actor, UserId } from "../catalog/types.ts";
import type { Transact } from "../postgres/database.ts";

export interface Services {
  /** Where people open the app, as in `https://example.com`. */
  origin: string;
  sessions: Sessions;
  /** On behalf of that person: RLS decides what they see. */
  transactAs(userId: UserId): Transact;
  /** `signal`: whoever asked left. */
  assistantFor(actor: Actor, signal: AbortSignal): AskDeps;
  conversationsFor(actor: Actor): ConversationDeps;
}
