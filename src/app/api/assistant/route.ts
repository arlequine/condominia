// The answer of the assistant, event by event, one JSON per line (specs/asistente-reglamento.md §5).
import { askAssistant, decideApprovals } from "../../../assistant/ask-assistant.ts";
import { encodeEvent } from "../../../assistant/chat.ts";
import { readRequest } from "../../../assistant/request.ts";
import { canOpen } from "../../../dashboards/pages.ts";
import { assistantFor } from "../../../web/assistant.ts";
import { requireAccess } from "../../../web/session.ts";

export async function POST(request: Request): Promise<Response> {
  // On every question: a deactivated account loses it even with its session open (B-01).
  const access = await requireAccess();
  if (access.kind !== "granted" || !canOpen(access.actor.role, "/assistant")) return new Response(null, { status: 403 });
  // A question, or the decisions of a paused one: deciding checks again who asks and their role (B-20).
  const sent = readRequest(await request.json().catch(() => null));
  const deps = assistantFor(access.actor, request.signal);
  const events = "decisions" in sent ? decideApprovals(sent, deps) : askAssistant(sent, deps);
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await events.next();
      if (next.done) controller.close();
      else controller.enqueue(new TextEncoder().encode(encodeEvent(next.value)));
    },
    // Whoever asked left: the loop stops and closes what it opened.
    async cancel() {
      await events.return(undefined);
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
