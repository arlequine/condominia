// What one review costs: tokens from the API's `usage` and a price table per model.
// The reviewer logs it on every call so cost is measured, not estimated (S6, topic 3).

export interface Usage {
  /** Uncached input tokens: the API reports cache reads and writes separately. */
  inputTokens: number;
  /** All output tokens, thinking included: this is what is billed. */
  outputTokens: number;
  /** The part of outputTokens spent on reasoning, when the API reports it. */
  thinkingTokens: number | null;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
}

/** USD per million tokens. Cache writes at the 5-minute TTL (1.25x input). */
interface Price {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

// Only the models the reviewer is compared on. Haiku 5.5's rate is for prompts up to
// 100K tokens; a review prompt is a few thousand.
export const prices: Readonly<Record<string, Price>> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

export function costUsd(model: string, usage: Usage): number | undefined {
  const price = prices[model];
  if (price === undefined) return undefined;
  return (
    (usage.inputTokens * price.input +
      usage.outputTokens * price.output +
      usage.cacheReadInputTokens * price.cacheRead +
      usage.cacheCreationInputTokens * price.cacheWrite) /
    1_000_000
  );
}

export function formatUsage(model: string, usage: Usage): string {
  const cost = costUsd(model, usage);
  const thinking = usage.thinkingTokens === null ? "" : ` (razonamiento ${usage.thinkingTokens})`;
  return (
    [
      `Revisor: uso de ${model}`,
      `entrada ${usage.inputTokens}`,
      `caché leída ${usage.cacheReadInputTokens}`,
      `caché escrita ${usage.cacheCreationInputTokens}`,
      `salida ${usage.outputTokens}${thinking}`,
      cost === undefined ? "costo desconocido (modelo sin precio en cost.ts)" : `costo ${cost.toFixed(6)} USD`,
    ].join(" · ") + "\n"
  );
}
