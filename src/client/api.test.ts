// How the browser reads what the API answers (specs/api.md, §5).
import assert from "node:assert/strict";
import { beforeEach, test } from "vitest";
import type { ClientResponse } from "hono/client";
import * as answers from "../api/answers.ts";
import { call, Failure } from "./api.ts";
import { session } from "./session.ts";
import type { Session } from "./session.ts";

const answering = (body: unknown, status = 200) => Promise.resolve(Response.json(body, { status }) as unknown as ClientResponse<any>);
const failing = async (request: Promise<ClientResponse<any>>): Promise<Failure> => {
  const failure = await call(request).then(
    () => null,
    (error: unknown) => error,
  );
  assert.ok(failure instanceof Failure);
  return failure;
};

const OPEN: Session = { kind: "open", role: "admin", residentials: [] };
beforeEach(() => {
  session.value = OPEN;
});

test("what it answers arrives as it is", async () => {
  assert.deepEqual(await call(answering({ created: 2 }, 201)), { created: 2 });
  assert.equal(session.value, OPEN);
});

test("a rejection keeps its code and its message, and the session stays open", async () => {
  const failure = await failing(answering(answers.failure("ALREADY_EXISTS", "Ya existe"), 409));
  assert.deepEqual([failure.code, failure.message], ["ALREADY_EXISTS", "Ya existe"]);
  assert.equal(session.value, OPEN);
});

test("without the API, it says the same as when the API fails", async () => {
  for (const request of [
    Promise.reject<ClientResponse<any>>(new TypeError("Failed to fetch")),
    Promise.resolve(new Response("Bad gateway", { status: 502 }) as unknown as ClientResponse<any>),
    answering({}, 500),
  ]) {
    const { code, message } = await failing(request);
    assert.deepEqual(answers.failure(code, message), answers.UNAVAILABLE);
  }
  assert.equal(session.value, OPEN);
});

test("any answer can end the session or take the access away (acceso L-03, L-05)", async () => {
  await failing(answering(answers.UNAUTHENTICATED, 401));
  assert.deepEqual(session.value, { kind: "ended" });
  for (const answer of [answers.DEACTIVATED, answers.NO_ACCESS]) {
    await failing(answering(answer, 403));
    assert.deepEqual(session.value, { kind: "blocked", message: answer.error.message });
  }
});
