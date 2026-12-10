import { latestThread } from "../../../assistant/conversation.ts";
import type { Actor } from "../../../catalog/types.ts";
import { conversationsFor } from "../../../web/assistant.ts";
import { Guarded } from "../guarded.tsx";
import { Chat } from "./chat.tsx";

export const metadata = { title: "Asistente · CondominIA" };

export default function AssistantPage() {
  return <Guarded path="/assistant">{(actor) => <Resumed actor={actor} />}</Guarded>;
}

/** Their last conversation, as they left it (specs/asistente-reglamento.md §5). */
async function Resumed({ actor }: { actor: Actor }) {
  const { threadId, exchanges } = await latestThread(conversationsFor(actor));
  return <Chat threadId={threadId} resumed={exchanges} />;
}
