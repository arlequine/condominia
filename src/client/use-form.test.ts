import assert from "node:assert/strict";
import { test } from "vitest";
import { useForm } from "./use-form.ts";

test("while it is sent the button waits, and the same message twice is two answers", async () => {
  const { promise, resolve } = Promise.withResolvers<string>();
  const { answer, sending, submit } = useForm(() => promise);
  assert.equal(answer.value, null);
  const sent = submit();
  assert.equal(sending.value, true);
  resolve("Creada");
  await sent;
  assert.equal(sending.value, false);
  assert.deepEqual(answer.value, { ok: true, message: "Creada", id: 1 });
  await submit();
  assert.deepEqual(answer.value, { ok: true, message: "Creada", id: 2 });
});

test("a rejection says why, and it can be sent again", async () => {
  const { answer, sending, submit } = useForm(() => Promise.reject(new Error("Ya existe")));
  await submit();
  assert.deepEqual(answer.value, { ok: false, message: "Ya existe", id: 1 });
  assert.equal(sending.value, false);
});
