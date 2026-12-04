import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { verdictSchema, type JudgeModel } from "./review.ts";

/**
 * The exemption judge on the Claude API: one request, no tools, structured output.
 * Effort is explicit because the default differs by model; refusals fall back
 * server-side ("default" routes by refusal category).
 */
export function createAnthropicJudge(client: Anthropic, model: string): JudgeModel {
  return async ({ system, user }) => {
    const response = await client.beta.messages.parse({
      model,
      max_tokens: 4096,
      system,
      messages: [{ role: "user", content: user }],
      output_config: { effort: "medium", format: betaZodOutputFormat(verdictSchema) },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    if (response.stop_reason === "refusal") return { kind: "refusal" };
    if (response.parsed_output == null) return { kind: "unparsed", stopReason: String(response.stop_reason) };
    return { kind: "verdict", verdict: response.parsed_output };
  };
}
