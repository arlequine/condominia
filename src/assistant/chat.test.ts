// What the screen shows of each question, event by event (specs/asistente-reglamento.md, B-08 to B-10).
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { asked, decodeEvents, encodeEvent, neverAsked, showEvent } from "./chat.ts";
import type { Exchange } from "./chat.ts";
import type { AssistantEvent, RuleSource } from "./types.ts";

const ruido = { articleId: "article-1", title: "Ruido", rulebook: "Interno", subdivision: "Los Robles" } as RuleSource;
const play = (...events: AssistantEvent[]): Exchange => events.reduce(showEvent, asked("¿Música?"));

describe("Asistente · pantalla", () => {
  test("a question starts waiting, with nothing to show", () => {
    assert.deepEqual(asked("¿Música?"), { question: "¿Música?", status: "waiting", answer: "", sources: [], error: null, approvals: [] });
  });

  test("the answer grows as it arrives, and the sources come at the end (B-09, B-10)", () => {
    assert.deepEqual(play({ type: "text", text: "Hasta " }, { type: "text", text: "las 23:00" }), {
      ...asked("¿Música?"),
      status: "writing",
      answer: "Hasta las 23:00",
    });
    assert.deepEqual(play({ type: "text", text: "Sí" }, { type: "done", sources: [ruido] }), {
      ...asked("¿Música?"),
      status: "done",
      answer: "Sí",
      sources: [ruido],
    });
  });

  test("what a turn said before asking for a tool is withdrawn (B-09)", () => {
    assert.deepEqual(play({ type: "text", text: "Voy a revisar" }, { type: "tool" }), { ...asked("¿Música?"), status: "consulting" });
    assert.equal(play({ type: "text", text: "Voy" }, { type: "tool" }, { type: "text", text: "Sí" }).answer, "Sí");
  });

  test("a turn that starts again withdraws what it had said (B-24)", () => {
    assert.deepEqual(play({ type: "text", text: "La alberca" }, { type: "restart" }), asked("¿Música?"));
    assert.equal(play({ type: "text", text: "La alberca" }, { type: "restart" }, { type: "text", text: "Abre a las 7:00" }).answer, "Abre a las 7:00");
  });

  test("an approval waits for the decisions, without what was said before asking (B-09, B-18)", () => {
    const drones = { id: "i1", articleId: "drones", title: "Drones", rulebook: "Interno", subdivision: "Los Robles" };
    const waiting = play({ type: "text", text: "Lo retiro" }, { type: "approval", approvals: [drones] });
    assert.deepEqual(waiting, { ...asked("¿Música?"), status: "approval", approvals: [drones] });
    // Once decided, it continues like any answer, and the buttons go.
    const decided: AssistantEvent[] = [
      { type: "text", text: "Listo" },
      { type: "done", sources: [] },
    ];
    assert.deepEqual(decided.reduce(showEvent, waiting), {
      ...asked("¿Música?"),
      status: "done",
      answer: "Listo",
    });
  });

  test("an error replaces whatever was shown (B-08)", () => {
    const message = "El asistente no está disponible. Inténtalo de nuevo en unos minutos";
    assert.deepEqual(play({ type: "text", text: "Según" }, { type: "error", code: "ASSISTANT_UNAVAILABLE", message }), {
      ...asked("¿Música?"),
      status: "error",
      error: message,
    });
  });

  test("a question the server refused leaves what was pending as it was (B-18, B-22)", () => {
    const refused = (code: "EMPTY_QUESTION" | "QUESTION_TOO_LONG" | "QUESTION_LIMIT" | "NO_ANSWER" | "ASSISTANT_UNAVAILABLE") =>
      neverAsked({ type: "error", code, message: "" });
    assert.deepEqual([refused("EMPTY_QUESTION"), refused("QUESTION_TOO_LONG"), refused("QUESTION_LIMIT")], [true, true, true]);
    assert.deepEqual([refused("NO_ANSWER"), refused("ASSISTANT_UNAVAILABLE"), neverAsked({ type: "done", sources: [] })], [false, false, false]);
  });

  test("events travel one per line, and arrive whole however the bytes are cut", async () => {
    const events: AssistantEvent[] = [{ type: "text", text: "Línea\ncon salto y ñ" }, { type: "tool" }, { type: "done", sources: [ruido] }];
    const bytes = new TextEncoder().encode(events.map(encodeEvent).join(""));
    // One byte at a time: a multibyte character and a line are split in two.
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
        controller.close();
      },
    });
    const received: AssistantEvent[] = [];
    for await (const event of decodeEvents(body)) received.push(event);
    assert.deepEqual(received, events);
  });

  test("a body that is not events, or that ends without the last one, is cut short", async () => {
    const decode = async (text: string) => {
      const received: AssistantEvent[] = [];
      try {
        for await (const event of decodeEvents(new Response(text).body!)) received.push(event);
        return { received, failed: false };
      } catch {
        return { received, failed: true };
      }
    };
    assert.deepEqual(await decode("<!doctype html>"), { received: [], failed: true });
    assert.deepEqual(await decode(`${encodeEvent({ type: "tool" })}{"type":"te`), { received: [{ type: "tool" }], failed: true });
  });
});
