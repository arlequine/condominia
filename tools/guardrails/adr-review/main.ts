// CLI entry point: BASE_SHA=… HEAD_SHA=… PR_BODY=… ANTHROPIC_API_KEY=… node tools/guardrails/adr-review/main.ts
// Prints the review comment in stdout; the workflow posts it on the PR.
import Anthropic from "@anthropic-ai/sdk";
import { createAnthropicJudge } from "./anthropic-judge.ts";
import { runReview } from "./review-run.ts";

const result = await runReview(process.env, process.cwd(), (apiKey, model) =>
  createAnthropicJudge(new Anthropic({ apiKey }), model),
);
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.code;
