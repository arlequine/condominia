import assert from "node:assert/strict";
import { test } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { Failure } from "./api.ts";
import { useLoad } from "./use-load.ts";

/** Each read waits until it is told what to answer. */
function setup() {
  const page = ref(1);
  const reads: { page: number; answer: (value: string) => void; fail: (error: Error) => void }[] = [];
  const scope = effectScope();
  const load = scope.run(() =>
    useLoad(() => {
      const { promise, resolve, reject } = Promise.withResolvers<string>();
      reads.push({ page: page.value, answer: resolve, fail: reject });
      return promise;
    }),
  )!;
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  return { page, reads, load, settle, scope };
}

test("it reads at once, and again when what it depends on changes, without losing what was shown", async () => {
  const { page, reads, load, settle } = setup();
  assert.equal(load.data.value, undefined);
  reads[0]!.answer("one");
  await settle();
  assert.equal(load.data.value, "one");

  page.value = 2;
  await nextTick();
  assert.deepEqual(
    reads.map((read) => read.page),
    [1, 2],
  );
  assert.equal(load.data.value, "one");
  reads[1]!.answer("two");
  await settle();
  assert.equal(load.data.value, "two");
});

test("a slow answer, or a slow failure, does not replace a later one", async () => {
  const { load, reads, settle } = setup();
  void load.reload();
  void load.reload();
  reads[2]!.answer("new");
  reads[1]!.answer("old");
  reads[0]!.fail(new Failure({ code: "UNAVAILABLE", message: "x" }));
  await settle();
  assert.equal(load.data.value, "new");
  assert.equal(load.failure.value, null);
});

test("a failure is told, and trying again clears it", async () => {
  const { load, reads, settle } = setup();
  const failure = new Failure({ code: "UNAVAILABLE", message: "x" });
  reads[0]!.fail(failure);
  await settle();
  assert.equal(load.failure.value, failure);
  void load.reload();
  reads[1]!.answer("back");
  await settle();
  assert.equal(load.failure.value, null);
  assert.equal(load.data.value, "back");
});

test("once the screen closes, it reads no more", async () => {
  const { page, reads, scope } = setup();
  scope.stop();
  page.value = 2;
  await nextTick();
  assert.equal(reads.length, 1);
});
