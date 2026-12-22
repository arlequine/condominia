// What any implementation of the conversations port must do (src/assistant/ports.ts, specs/asistente-reglamento.md B-15 and B-22).
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { MAX_QUESTIONS_PER_DAY } from "./limits.ts";
import type { Threads } from "./ports.ts";

/** The conversations of Ana and of Cira, two people, over the same storage, where time can pass. */
export type MakeThreads = () => Promise<{ ana: Threads; cira: Threads; minutesPass: (minutes: number) => Promise<void> }>;

export function describeThreadsContract(name: string, make: MakeThreads): void {
  describe(name, () => {
    test("a new conversation is of whoever started it, and only theirs", async () => {
      const { ana, cira } = await make();
      const id = await ana.start();
      assert.equal(await ana.touch(id), true);
      assert.equal(await cira.touch(id), false);
    });

    test("one that does not exist looks the same as one of another person", async () => {
      const { ana } = await make();
      for (const id of ["00000000-0000-4000-8000-0000000000ff", "no-es-un-id", ""]) assert.equal(await ana.touch(id), false, id);
    });

    test("the latest is the one with the most recent question, never one of another person", async () => {
      const { ana, cira } = await make();
      assert.equal(await ana.latest(), null);
      const first = await ana.start();
      const second = await ana.start();
      await ana.touch(second);
      await ana.touch(first);
      await cira.touch(await cira.start());
      assert.equal(await ana.latest(), first);
    });

    test("asking records the question in the conversation, if it is theirs", async () => {
      const { ana, cira } = await make();
      const first = await ana.start();
      const second = await ana.start();
      await ana.touch(second);
      assert.equal(await ana.ask(first), "recorded");
      assert.equal(await ana.latest(), first);
      for (const id of [await cira.start(), "00000000-0000-4000-8000-0000000000ff", "no-es-un-id"]) assert.equal(await ana.ask(id), "THREAD_NOT_FOUND", id);
    });

    test("nobody asks more than the limit in 24 hours, adding up all their conversations (B-22)", async () => {
      const { ana, cira, minutesPass } = await make();
      const [first, second] = [await ana.start(), await ana.start()];
      // Neither one that is not theirs nor deciding an approval counts.
      await ana.ask("no-es-un-id");
      await ana.touch(first);
      assert.equal(await ana.ask(first), "recorded");
      await minutesPass(60);
      for (let i = 2; i <= MAX_QUESTIONS_PER_DAY; i++) assert.equal(await ana.ask(first), "recorded", String(i));
      assert.equal(await ana.ask(second), "QUESTION_LIMIT");
      assert.equal(await ana.latest(), first, "the conversation does not change");
      assert.equal(await ana.touch(second), true);
      assert.equal(await cira.ask(await cira.start()), "recorded");

      await minutesPass(23 * 60 - 1);
      assert.equal(await ana.ask(first), "QUESTION_LIMIT");
      // 24 hours after the first one there is room for one, and only one.
      await minutesPass(1);
      assert.equal(await ana.ask(first), "recorded");
      assert.equal(await ana.ask(first), "QUESTION_LIMIT");
    });

    test("every conversation started is a new one", async () => {
      const { ana } = await make();
      assert.notEqual(await ana.start(), await ana.start());
    });
  });
}
