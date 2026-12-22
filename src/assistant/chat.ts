// What the screen shows of each question, and how the events travel to it (specs/asistente-reglamento.md, B-08 to B-10).
// Without the loop or LangChain: the browser loads it.
import type { Approval, AssistantEvent, RuleSource } from "./types.ts";

export interface Exchange {
  question: string;
  status: "waiting" | "consulting" | "writing" | "approval" | "done" | "error";
  answer: string;
  sources: RuleSource[];
  error: string | null;
  approvals: Approval[]; // waiting for the person to decide them (B-18)
}

export function asked(question: string): Exchange {
  return { question, status: "waiting", answer: "", sources: [], error: null, approvals: [] };
}

export function showEvent(exchange: Exchange, event: AssistantEvent): Exchange {
  switch (event.type) {
    case "text":
      return { ...exchange, status: "writing", answer: exchange.answer + event.text };
    case "tool":
      return { ...exchange, status: "consulting", answer: "" };
    case "restart":
      return { ...exchange, status: "waiting", answer: "" };
    case "done":
      return { ...exchange, status: "done", sources: event.sources, approvals: [] };
    // What it said before asking is not the answer (B-09): it waits for the decisions.
    case "approval":
      return { ...exchange, status: "approval", answer: "", approvals: event.approvals };
    case "error":
      return { ...exchange, status: "error", answer: "", error: event.message, approvals: [] };
  }
}

/** The server refused the question before it was part of the conversation: what was pending is still pending (B-18, B-22). */
export function neverAsked(event: AssistantEvent): boolean {
  return event.type === "error" && ["EMPTY_QUESTION", "QUESTION_TOO_LONG", "QUESTION_LIMIT"].includes(event.code);
}

/** One JSON per line: the text of an event never has a line break of its own once encoded. */
export function encodeEvent(event: AssistantEvent): string {
  return `${JSON.stringify(event)}\n`;
}

/** Fails if the body is not events or ends halfway through one. */
export async function* decodeEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<AssistantEvent> {
  const decoder = new TextDecoder();
  let pending = "";
  for await (const bytes of body) {
    // `stream`: a character may come split between two parts.
    const lines = (pending + decoder.decode(bytes, { stream: true })).split("\n");
    pending = lines.pop()!;
    for (const line of lines) yield JSON.parse(line) as AssistantEvent;
  }
  if (pending !== "") throw new Error("Respuesta incompleta");
}
