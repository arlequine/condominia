// The answer of the assistant, event by event, one JSON per line (specs/asistente-reglamento.md §5).
import { askAssistant } from "../../../assistant/ask-assistant.ts";
import { encodeEvent } from "../../../assistant/chat.ts";
import { canOpen } from "../../../dashboards/pages.ts";
import { assistantFor } from "../../../web/assistant.ts";
import { requireAccess } from "../../../web/session.ts";

export async function POST(request: Request): Promise<Response> {
  // On every question: a deactivated account loses it even with its session open (B-01).
  const access = await requireAccess();
  if (access.kind !== "granted" || !canOpen(access.actor.role, "/assistant")) return new Response(null, { status: 403 });
  const body: unknown = await request.json().catch(() => null);
  const question = typeof body === "object" && body !== null && "question" in body && typeof body.question === "string" ? body.question : "";
  const sent = typeof body === "object" && body !== null && "threadId" in body && typeof body.threadId === "string" ? body.threadId : null;

  const deps = assistantFor(access.actor, request.signal);
  // Until the screen opens a conversation (scenario 17), a question without one starts it here: never chosen by the browser (B-15).
  const threadId = sent ?? (await deps.threads.start());
  const events = askAssistant({ question, threadId }, deps);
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
