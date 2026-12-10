// What any implementation of the conversations port must do (src/assistant/ports.ts, specs/asistente-reglamento.md B-15).
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import type { Threads } from "./ports.ts";

/** The conversations of Ana and of Cira, two people, over the same storage. */
export type MakeThreads = () => Promise<{ ana: Threads; cira: Threads }>;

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

    test("every conversation started is a new one", async () => {
      const { ana } = await make();
      assert.notEqual(await ana.start(), await ana.start());
    });
  });
}
