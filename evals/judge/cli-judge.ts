// The exemption judge through Claude Code (`claude -p`) instead of the API: the same
// prompt and the same verdict schema, billed to a subscription instead of API credit.
// It is the same model and prompt, not the same request: Claude Code wraps the call.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { verdictSchema, type JudgeModel, type ModelReply } from "../../tools/guardrails/adr-review/review.ts";

export interface CliRun {
  status: number | null;
  stdout: string;
  stderr: string;
}

export type RunCli = (args: string[], input: string, cwd: string) => CliRun;

export const runClaude: RunCli = (args, input, cwd) => {
  const env = { ...process.env };
  delete env["CLAUDECODE"];
  delete env["CLAUDE_CODE_ENTRYPOINT"];
  const run = spawnSync("claude", args, { input, cwd, env, encoding: "utf8", timeout: 5 * 60_000 });
  return { status: run.status, stdout: run.stdout ?? "", stderr: run.stderr ?? "" };
};

export function cliArgs(system: string, model: string, effort: string, answerSchema: z.ZodType = verdictSchema): string[] {
  // Claude Code's validator does not know the draft zod names in $schema and rejects it.
  const { $schema: _draft, ...schema } = z.toJSONSchema(answerSchema);
  return [
    "-p",
    "--model",
    model,
    "--effort",
    effort,
    // Replaces Claude Code's own system prompt: the judge sees only the reviewer's.
    "--system-prompt",
    system,
    "--json-schema",
    JSON.stringify(schema),
    // No tools, no project or user settings, no MCP: a single answer, like the API call.
    "--tools",
    "",
    // Only "local" settings, which an empty temp directory does not have: nothing loads.
    "--setting-sources",
    "local",
    "--strict-mcp-config",
    "--no-session-persistence",
    "--output-format",
    "json",
  ];
}

/**
 * Runs from an empty temporary directory, so no CLAUDE.md is discovered. Usage is not
 * comparable to the API's (Claude Code adds its own context), so it is reported as zero
 * tokens with the run's equivalent cost left to the caller.
 */
export function createCliJudge(model: string, effort = "medium", run: RunCli = runClaude): JudgeModel {
  return async ({ system, user }) => {
    const cwd = mkdtempSync(join(tmpdir(), "judge-"));
    try {
      const result = run(cliArgs(system, model, effort), user, cwd);
      return {
        reply: replyOf(result),
        model,
        usage: { inputTokens: 0, outputTokens: 0, thinkingTokens: null, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 },
      };
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  };
}

export function replyOf({ status, stdout, stderr }: CliRun): ModelReply {
  let output: Record<string, unknown>;
  try {
    output = JSON.parse(stdout) as Record<string, unknown>;
  } catch {
    throw new Error(`claude -p no devolvió JSON (salida ${status}): ${stderr.trim().slice(-500)}`);
  }
  if (output["is_error"] === true) throw new Error(`claude -p falló: ${String(output["result"])}`);
  if (output["stop_reason"] === "refusal") return { kind: "refusal" };
  // The schema's answer arrives as structured_output; older builds leave it as JSON text in result.
  const candidates = [output["structured_output"], parseText(output["result"])];
  for (const candidate of candidates) {
    const parsed = verdictSchema.safeParse(candidate);
    if (parsed.success) return { kind: "verdict", verdict: parsed.data };
  }
  return { kind: "unparsed", stopReason: String(output["stop_reason"] ?? output["subtype"] ?? "unknown") };
}

function parseText(value: unknown): unknown {
  if (typeof value !== "string") return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}
