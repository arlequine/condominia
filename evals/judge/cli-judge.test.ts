import { chmodSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { cliArgs, createCliJudge, replyOf, runClaude, type CliRun, type RunCli } from "./cli-judge.ts";

const ok = (output: Record<string, unknown>): CliRun => ({ status: 0, stdout: JSON.stringify(output), stderr: "" });

function recording(result: CliRun) {
  const calls: { args: string[]; input: string; cwd: string; cwdExisted: boolean; cwdEmpty: boolean }[] = [];
  const run: RunCli = (args, input, cwd) => {
    calls.push({ args, input, cwd, cwdExisted: existsSync(cwd), cwdEmpty: readdirSync(cwd).length === 0 });
    return result;
  };
  return { run, calls };
}

test("the CLI gets the reviewer's system prompt, the verdict schema, the model and no tools or settings", () => {
  const args = cliArgs("SISTEMA", "claude-haiku-5-5", "low");

  const value = (flag: string) => args[args.indexOf(flag) + 1];
  expect(args[0]).toBe("-p");
  expect(value("--model")).toBe("claude-haiku-5-5");
  expect(value("--effort")).toBe("low");
  expect(value("--system-prompt")).toBe("SISTEMA");
  expect(JSON.parse(value("--json-schema")!)).toMatchObject({
    type: "object",
    properties: { verdict: { enum: ["accepted", "rejected"] }, reason: { type: "string" } },
    required: ["verdict", "reason"],
  });
  // `claude` rejects the whole call if the schema names a draft it does not know.
  expect(JSON.parse(value("--json-schema")!)).not.toHaveProperty("$schema");
  expect(value("--tools")).toBe("");
  expect(value("--setting-sources")).toBe("local");
  expect(args).toContain("--strict-mcp-config");
  expect(args).toContain("--no-session-persistence");
  expect(value("--output-format")).toBe("json");
});

test("the judge sends the user prompt on stdin from an empty temporary directory, then removes it", async () => {
  const { run, calls } = recording(ok({ structured_output: { verdict: "accepted", reason: "r" } }));

  const judgement = await createCliJudge("claude-opus-5-5", undefined, run)({ system: "S", user: "U" });

  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({ input: "U", cwdExisted: true, cwdEmpty: true });
  expect(calls[0]?.args[calls[0].args.indexOf("--effort") + 1]).toBe("medium");
  expect(existsSync(calls[0]!.cwd)).toBe(false);
  expect(judgement).toEqual({
    reply: { kind: "verdict", verdict: { verdict: "accepted", reason: "r" } },
    model: "claude-opus-5-5",
    usage: { inputTokens: 0, outputTokens: 0, thinkingTokens: null, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 },
  });
});

test("the temporary directory is removed even if the CLI fails", async () => {
  const { run, calls } = recording({ status: 1, stdout: "", stderr: "boom" });

  await expect(createCliJudge("m", "medium", run)({ system: "S", user: "U" })).rejects.toThrow("claude -p no devolvió JSON (salida 1): boom");
  expect(existsSync(calls[0]!.cwd)).toBe(false);
});

test("the verdict comes from structured_output, or from JSON text in result", () => {
  expect(replyOf(ok({ structured_output: { verdict: "rejected", reason: "no" } }))).toEqual({
    kind: "verdict",
    verdict: { verdict: "rejected", reason: "no" },
  });
  expect(replyOf(ok({ result: '{"verdict":"accepted","reason":"sí"}' }))).toEqual({
    kind: "verdict",
    verdict: { verdict: "accepted", reason: "sí" },
  });
});

test("a refusal is a refusal; an answer outside the schema is unparsed, with why it stopped", () => {
  expect(replyOf(ok({ stop_reason: "refusal", structured_output: { verdict: "accepted", reason: "" } }))).toEqual({ kind: "refusal" });
  expect(replyOf(ok({ stop_reason: "end_turn", result: "Acepto la excepción." }))).toEqual({ kind: "unparsed", stopReason: "end_turn" });
  expect(replyOf(ok({ subtype: "error_max_turns", structured_output: { verdict: "maybe" } }))).toEqual({
    kind: "unparsed",
    stopReason: "error_max_turns",
  });
  expect(replyOf(ok({ result: 42 }))).toEqual({ kind: "unparsed", stopReason: "unknown" });
});

test("an error reported by Claude Code is an error, not a verdict", () => {
  expect(() => replyOf(ok({ is_error: true, result: "Credit balance is too low" }))).toThrow("claude -p falló: Credit balance is too low");
  expect(() => replyOf({ status: null, stdout: "no json", stderr: "x".repeat(600) })).toThrow(/^claude -p no devolvió JSON \(salida null\): x{500}$/);
});

test("runClaude runs the claude on PATH with the args, stdin and cwd, outside any parent Claude Code session", () => {
  const bin = mkdtempSync(join(tmpdir(), "fake-claude-"));
  const cwd = mkdtempSync(join(tmpdir(), "fake-cwd-"));
  // A stand-in claude: prints its args, stdin, cwd and whether it inherited CLAUDECODE.
  writeFileSync(
    join(bin, "claude"),
    '#!/bin/sh\necho "args=$*"; echo "stdin=$(cat)"; echo "cwd=$(pwd)"; echo "nested=${CLAUDECODE:-no}"; echo err >&2; exit 3\n',
  );
  chmodSync(join(bin, "claude"), 0o755);
  const saved = { PATH: process.env["PATH"], CLAUDECODE: process.env["CLAUDECODE"] };
  process.env["PATH"] = `${bin}:${saved.PATH}`;
  process.env["CLAUDECODE"] = "1";
  try {
    expect(runClaude(["-p", "--model", "m"], "PROMPT", cwd)).toEqual({
      status: 3,
      stdout: `args=-p --model m\nstdin=PROMPT\ncwd=${cwd}\nnested=no\n`,
      stderr: "err\n",
    });
  } finally {
    process.env["PATH"] = saved.PATH;
    if (saved.CLAUDECODE === undefined) delete process.env["CLAUDECODE"];
    else process.env["CLAUDECODE"] = saved.CLAUDECODE;
    rmSync(bin, { recursive: true, force: true });
    rmSync(cwd, { recursive: true, force: true });
  }
});
