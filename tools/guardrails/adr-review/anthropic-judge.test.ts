import type Anthropic from "@anthropic-ai/sdk";
import { expect, test } from "vitest";
import { createAnthropicJudge } from "./anthropic-judge.ts";

// A stub of the only SDK method the judge uses; it records the request it gets.
function stubClient(response: { stop_reason: string; parsed_output: unknown }) {
  const calls: Record<string, unknown>[] = [];
  const client = {
    beta: { messages: { parse: async (params: Record<string, unknown>) => (calls.push(params), response) } },
  } as unknown as Anthropic;
  return { client, calls };
}

const prompt = { system: "S", user: "U" };

test("asks the configured model with the prompt, structured output, explicit effort and refusal fallbacks", async () => {
  const { client, calls } = stubClient({ stop_reason: "end_turn", parsed_output: { verdict: "accepted", reason: "ok" } });

  await createAnthropicJudge(client, "claude-opus-5-5")(prompt);

  expect(calls).toHaveLength(1);
  const params = calls[0] as Record<string, any>;
  expect(params["model"]).toBe("claude-opus-5-5");
  expect(params["system"]).toBe("S");
  expect(params["messages"]).toEqual([{ role: "user", content: "U" }]);
  expect(params["output_config"].effort).toBe("medium");
  expect(params["output_config"].format).toBeDefined();
  expect(params["betas"]).toEqual(["server-side-fallback-2026-07-01"]);
  expect(params["fallbacks"]).toBe("default");
  expect(params["max_tokens"]).toBeGreaterThanOrEqual(4000);
});

test("a parsed reply is a verdict", async () => {
  const { client } = stubClient({ stop_reason: "end_turn", parsed_output: { verdict: "rejected", reason: "no" } });

  expect(await createAnthropicJudge(client, "m")(prompt)).toEqual({
    kind: "verdict",
    verdict: { verdict: "rejected", reason: "no" },
  });
});

test("a refusal is reported as such, even if something was parsed", async () => {
  const { client } = stubClient({ stop_reason: "refusal", parsed_output: { verdict: "accepted", reason: "?" } });

  expect(await createAnthropicJudge(client, "m")(prompt)).toEqual({ kind: "refusal" });
});

test("a reply without a parsed verdict is unparsed, with its stop reason", async () => {
  const { client } = stubClient({ stop_reason: "max_tokens", parsed_output: null });

  expect(await createAnthropicJudge(client, "m")(prompt)).toEqual({ kind: "unparsed", stopReason: "max_tokens" });
});
