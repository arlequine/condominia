import type Anthropic from "@anthropic-ai/sdk";
import { expect, test } from "vitest";
import { createAnthropicJudge } from "./anthropic-judge.ts";

const usage = {
  input_tokens: 1200,
  output_tokens: 300,
  output_tokens_details: { thinking_tokens: 250 },
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
};

// A stub of the only SDK method the judge uses; it records the request it gets.
function stubClient(response: Record<string, unknown>) {
  const calls: Record<string, unknown>[] = [];
  const full = { model: "claude-opus-5-5", usage, ...response };
  const client = {
    beta: { messages: { parse: async (params: Record<string, unknown>) => (calls.push(params), full) } },
  } as unknown as Anthropic;
  return { client, calls };
}

const prompt = { system: "S", user: "U" };
const verdict = { stop_reason: "end_turn", parsed_output: { verdict: "accepted", reason: "ok" } };

test("asks the configured model with the prompt, structured output, explicit effort and refusal fallbacks", async () => {
  const { client, calls } = stubClient(verdict);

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

test.each(["claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-fable-5-1", "claude-fable-5-2"])(
  "%s is asked with server-side refusal fallbacks",
  async (model) => {
    const { client, calls } = stubClient(verdict);

    await createAnthropicJudge(client, model)(prompt);

    expect(calls[0]).toMatchObject({ betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
  },
);

test("effort can be chosen, for the cost comparison", async () => {
  const { client, calls } = stubClient(verdict);

  await createAnthropicJudge(client, "claude-opus-5-5", "low")(prompt);

  expect((calls[0] as Record<string, any>)["output_config"].effort).toBe("low");
});

test("a model without server-side fallbacks (Haiku 5.5) is asked without them", async () => {
  const { client, calls } = stubClient(verdict);

  await createAnthropicJudge(client, "claude-haiku-5-5")(prompt);

  const params = calls[0] as Record<string, any>;
  expect(params["model"]).toBe("claude-haiku-5-5");
  expect(params).not.toHaveProperty("betas");
  expect(params).not.toHaveProperty("fallbacks");
  expect(params["output_config"].effort).toBe("medium");
});

test("a parsed reply is a verdict, with the model that answered and its usage", async () => {
  const { client } = stubClient({
    stop_reason: "end_turn",
    parsed_output: { verdict: "rejected", reason: "no" },
    model: "claude-opus-5",
  });

  expect(await createAnthropicJudge(client, "claude-opus-5-5")(prompt)).toEqual({
    reply: { kind: "verdict", verdict: { verdict: "rejected", reason: "no" } },
    model: "claude-opus-5",
    usage: { inputTokens: 1200, outputTokens: 300, thinkingTokens: 250, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 },
  });
});

test("usage fields the API leaves null are read as zero cache tokens and unknown thinking", async () => {
  const { client } = stubClient({
    ...verdict,
    usage: {
      input_tokens: 10,
      output_tokens: 5,
      output_tokens_details: null,
      cache_read_input_tokens: null,
      cache_creation_input_tokens: null,
    },
  });

  const { usage: read } = await createAnthropicJudge(client, "m")(prompt);

  expect(read).toEqual({ inputTokens: 10, outputTokens: 5, thinkingTokens: null, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 });
});

test("cache tokens are reported when the API returns them", async () => {
  const { client } = stubClient({
    ...verdict,
    usage: { ...usage, cache_read_input_tokens: 700, cache_creation_input_tokens: 90 },
  });

  const { usage: read } = await createAnthropicJudge(client, "m")(prompt);

  expect(read.cacheReadInputTokens).toBe(700);
  expect(read.cacheCreationInputTokens).toBe(90);
});

test("a refusal is reported as such, even if something was parsed", async () => {
  const { client } = stubClient({ stop_reason: "refusal", parsed_output: { verdict: "accepted", reason: "?" } });

  expect((await createAnthropicJudge(client, "m")(prompt)).reply).toEqual({ kind: "refusal" });
});

test("a reply without a parsed verdict is unparsed, with its stop reason", async () => {
  const { client } = stubClient({ stop_reason: "max_tokens", parsed_output: null });

  expect((await createAnthropicJudge(client, "m")(prompt)).reply).toEqual({ kind: "unparsed", stopReason: "max_tokens" });
});
