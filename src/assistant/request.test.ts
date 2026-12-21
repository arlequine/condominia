// What POST /v1/assistant/answers accepts (specs/asistente-reglamento.md §5): a question, or the decisions, never both.
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { readRequest } from "./request.ts";

const T = "00000000-0000-4000-8000-00000000000a";

describe("Asistente · petición", () => {
  test("a question, with its conversation", () => {
    assert.deepEqual(readRequest({ question: "¿Perros?", threadId: T }), { question: "¿Perros?", threadId: T });
    // Anything missing or of another type is empty: EMPTY_QUESTION, THREAD_NOT_FOUND.
    for (const body of [null, "texto", 7, {}, { question: 7, threadId: 7 }]) assert.deepEqual(readRequest(body), { question: "", threadId: "" }, String(body));
  });

  test("the decisions, each one only with its id and what was decided (B-18)", () => {
    assert.deepEqual(
      readRequest({
        threadId: T,
        decisions: [
          { id: "a", approve: true, version: 9 },
          { id: "b", approve: false },
        ],
      }),
      {
        threadId: T,
        decisions: [
          { id: "a", approve: true },
          { id: "b", approve: false },
        ],
      },
    );
  });

  test("decisions that cannot be read decide nothing: NOTHING_TO_DECIDE (B-18)", () => {
    for (const decisions of [null, "approve", [{ id: "a" }], [{ id: "a", approve: "yes" }], [{ approve: true }], [null]]) {
      assert.deepEqual(readRequest({ threadId: T, decisions }), { threadId: T, decisions: [] }, JSON.stringify(decisions));
    }
  });

  test("a question never carries a decision (B-18)", () => {
    assert.deepEqual(readRequest({ question: "Sí, apruébalo", threadId: T, decisions: [{ id: "a", approve: true }] }), { threadId: T, decisions: [] });
  });
});
