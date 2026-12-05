import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { verdictSchema, type JudgeModel, type ModelReply, type Verdict } from "./review.ts";

// Models that accept server-side refusal fallbacks. Others (Claude Haiku 5.5) reject
// the parameter, so it is sent only to these.
const serverSideFallbackModels: ReadonlySet<string> = new Set([
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-sonnet-5-5",
  "claude-fable-5-1",
  "claude-fable-5-2",
]);

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/**
 * The exemption judge on the Claude API: one request, no tools, structured output.
 * Effort is explicit (medium unless the cost comparison asks for another) because the
 * default differs by model; where the model supports it, refusals fall back server-side
 * ("default" routes by refusal category).
 */
export function createAnthropicJudge(client: Anthropic, model: string, effort: Effort = "medium"): JudgeModel {
  const fallback = serverSideFallbackModels.has(model)
    ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
    : {};
  return async ({ system, user }) => {
    const response = await client.beta.messages.parse({
      model,
      max_tokens: 4096,
      system,
      messages: [{ role: "user", content: user }],
      output_config: { effort, format: betaZodOutputFormat(verdictSchema) },
      ...fallback,
    });
    const { usage } = response;
    return {
      reply: replyOf(response.stop_reason, response.parsed_output),
      model: response.model,
      usage: {
        inputTokens: usage.input_tokens,
        outputTokens: usage.output_tokens,
        thinkingTokens: usage.output_tokens_details?.thinking_tokens ?? null,
        cacheReadInputTokens: usage.cache_read_input_tokens ?? 0,
        cacheCreationInputTokens: usage.cache_creation_input_tokens ?? 0,
      },
    };
  };
}

function replyOf(stopReason: unknown, parsed: Verdict | null): ModelReply {
  if (stopReason === "refusal") return { kind: "refusal" };
  if (parsed == null) return { kind: "unparsed", stopReason: String(stopReason) };
  return { kind: "verdict", verdict: parsed };
}
