import { expect, test } from "vitest";
import { costUsd, formatUsage, type Usage } from "./cost.ts";

const usage: Usage = {
  inputTokens: 1_000_000,
  outputTokens: 1_000_000,
  thinkingTokens: 800_000,
  cacheReadInputTokens: 1_000_000,
  cacheCreationInputTokens: 1_000_000,
};

test("cost adds each kind of token at its own price per million (Opus 5.5)", () => {
  expect(costUsd("claude-opus-5-5", usage)).toBeCloseTo(4 + 20 + 0.2 + 5, 10);
});

test("cost adds each kind of token at its own price per million (Haiku 5.5)", () => {
  expect(costUsd("claude-haiku-5-5", usage)).toBeCloseTo(0.1 + 0.5 + 0.01 + 0.125, 10);
});

test("each kind of token is priced separately", () => {
  const none = { inputTokens: 0, outputTokens: 0, thinkingTokens: null, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 };
  expect(costUsd("claude-opus-5-5", { ...none, inputTokens: 1_000_000 })).toBe(4);
  expect(costUsd("claude-opus-5-5", { ...none, outputTokens: 1_000_000 })).toBe(20);
  expect(costUsd("claude-opus-5-5", { ...none, cacheReadInputTokens: 1_000_000 })).toBe(0.2);
  expect(costUsd("claude-opus-5-5", { ...none, cacheCreationInputTokens: 1_000_000 })).toBe(5);
});

test("a model without a price has an unknown cost", () => {
  expect(costUsd("claude-sonnet-5-5", usage)).toBeUndefined();
});

test("the log line shows every token count, the reasoning share and the cost", () => {
  const line = formatUsage("claude-opus-5-5", {
    inputTokens: 1200,
    outputTokens: 300,
    thinkingTokens: 250,
    cacheReadInputTokens: 0,
    cacheCreationInputTokens: 0,
  });

  expect(line).toBe(
    "Revisor: uso de claude-opus-5-5 · entrada 1200 · caché leída 0 · caché escrita 0 · salida 300 (razonamiento 250) · costo 0.010800 USD\n",
  );
});

test("the log line omits the reasoning share when unknown and says when the cost is unknown", () => {
  const line = formatUsage("claude-sonnet-5-5", {
    inputTokens: 10,
    outputTokens: 5,
    thinkingTokens: null,
    cacheReadInputTokens: 3,
    cacheCreationInputTokens: 2,
  });

  expect(line).toBe(
    "Revisor: uso de claude-sonnet-5-5 · entrada 10 · caché leída 3 · caché escrita 2 · salida 5 · costo desconocido (modelo sin precio en cost.ts)\n",
  );
});
