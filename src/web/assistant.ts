// The assistant for whoever is asking, with the real services (specs/asistente-reglamento.md).
import "server-only";
import type { AskDeps } from "../assistant/ask-assistant.ts";
import type { ConversationDeps } from "../assistant/conversation.ts";
import { modelFromConfig } from "../assistant/model.ts";
import { connectSiteInspector } from "../assistant/site-inspector.ts";
import { openToolbox } from "../assistant/toolbox.ts";
import type { Actor } from "../catalog/types.ts";
import { PostgresRules } from "../rules/postgres/postgres-rules.ts";
import { searchRules } from "../rules/search-rules.ts";
import { VoyageEmbedder } from "../rules/voyage/voyage-embedder.ts";
import { PostgresThreads } from "../assistant/postgres/postgres-threads.ts";
import { postgresWithdraw } from "../assistant/postgres/postgres-withdraw.ts";
import { conversations, transactAs } from "./database.ts";
import { env } from "./env.ts";

export function assistantFor(actor: Actor, signal: AbortSignal): AskDeps {
  // Only its id reaches the database, which acts for it (B-03). Nothing about it reaches the model (B-12).
  const repo = new PostgresRules(transactAs(actor.id));
  const search = (cmd: { question: string }) => searchRules(cmd, { repo, embedder: new VoyageEmbedder({ apiKey: env("VOYAGE_API_KEY") }) });
  return {
    model: () => modelFromConfig(process.env["ASSISTANT_MODEL"]),
    openToolbox: () =>
      openToolbox(actor.role, {
        search,
        connectSite: () => connectSiteInspector(env("SITE_INSPECTOR_ROOT")),
        // Only the administration receives it, and it only runs once approved (B-18).
        withdraw: postgresWithdraw(actor, transactAs(actor.id)),
      }),
    ...conversationsFor(actor),
    signal,
  };
}

/** The conversations of whoever is asking: RLS keeps them to their owner (B-15). */
export function conversationsFor(actor: Actor): ConversationDeps {
  return { threads: new PostgresThreads(transactAs(actor.id)), checkpointer: conversations() };
}
