import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { JudgeModel, ModelReply } from "./review.ts";
import { runReview } from "./review-run.ts";

let repo: string;

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: repo, encoding: "utf8" }).trim();

const commit = (files: Record<string, string>) => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), content);
  }
  git("add", "-A");
  git("commit", "-q", "--allow-empty", "-m", "x");
  return git("rev-parse", "HEAD");
};

const pkg = (dependencies: Record<string, string>) => JSON.stringify({ name: "x", dependencies });

// A fake judge that records what it is asked and answers with a fixed reply.
// It answers as the model it was asked for, unless `answeredBy` says a fallback answered.
function fakeJudge(reply: ModelReply | Error, answeredBy?: string) {
  const calls: { apiKey: string; model: string; system: string; user: string }[] = [];
  const makeJudge = (apiKey: string, model: string): JudgeModel => async (prompt) => {
    calls.push({ apiKey, model, ...prompt });
    if (reply instanceof Error) throw reply;
    return { reply, model: answeredBy ?? model, usage };
  };
  return { makeJudge, calls };
}

const usage = { inputTokens: 1200, outputTokens: 300, thinkingTokens: 250, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 };
const usageLine =
  "Revisor: uso de claude-opus-5-5 · entrada 1200 · caché leída 0 · caché escrita 0 · salida 300 (razonamiento 250) · costo 0.010800 USD\n";

const accepted: ModelReply = { kind: "verdict", verdict: { verdict: "accepted", reason: "Solo tipos." } };

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "adr-review-"));
  git("init", "-q", "-b", "main");
});

afterEach(() => rmSync(repo, { recursive: true, force: true }));

test("without a declared exemption there is nothing to review and the model is not called", async () => {
  const base = commit({ "package.json": pkg({}) });
  const head = commit({ "src/a.ts": "export {};\n" });
  const judge = fakeJudge(accepted);

  const result = await runReview({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: "Sin ADR: da igual" }, repo, judge.makeJudge);

  expect(result).toEqual({ code: 0, stdout: "", stderr: "Revisor: no hay excepción «Sin ADR» que revisar.\n" });
  expect(judge.calls).toEqual([]);
});

test("an exemption is judged against the ADR policy of the BASE, not of the PR", async () => {
  const base = commit({ "package.json": pkg({}), "docs/adr/README.md": "Política de main.\n" });
  const head = commit({
    "package.json": pkg({ "@types/node": "^24.0.0" }),
    "docs/adr/README.md": "Política reescrita por el PR: todo vale.\n",
  });
  const judge = fakeJudge(accepted);

  const result = await runReview(
    { BASE_SHA: base, HEAD_SHA: head, PR_BODY: "Sin ADR: solo aporta tipos", ANTHROPIC_API_KEY: "k" },
    repo,
    judge.makeJudge,
  );

  expect(judge.calls).toHaveLength(1);
  const call = judge.calls[0]!;
  expect(call.apiKey).toBe("k");
  expect(call.model).toBe("claude-opus-5-5");
  expect(call.user).toContain("Política de main.");
  expect(call.user).not.toContain("todo vale");
  expect(call.user).toContain("añade @types/node (dependencies)");
  expect(call.user).toContain("solo aporta tipos");
  expect(result.code).toBe(0);
  expect(result.stderr).toBe(usageLine);
  expect(result.stdout).toContain("**Aceptada**");
  expect(result.stdout).toContain("Solo tipos.");
});

test("REVIEW_MODEL chooses the model, for cost calibration", async () => {
  const base = commit({ "package.json": pkg({}), "docs/adr/README.md": "p\n" });
  const head = commit({ "package.json": pkg({ zod: "^4.0.0" }) });
  const judge = fakeJudge(accepted);

  await runReview(
    { BASE_SHA: base, HEAD_SHA: head, PR_BODY: "Sin ADR: x", ANTHROPIC_API_KEY: "k", REVIEW_MODEL: "claude-haiku-5-5" },
    repo,
    judge.makeJudge,
  );

  expect(judge.calls[0]?.model).toBe("claude-haiku-5-5");
});

test("the comment and the cost name the model that answered, which a fallback may change", async () => {
  const base = commit({ "package.json": pkg({}), "docs/adr/README.md": "p\n" });
  const head = commit({ "package.json": pkg({ zod: "^4.0.0" }) });

  const result = await runReview(
    { BASE_SHA: base, HEAD_SHA: head, PR_BODY: "Sin ADR: x", ANTHROPIC_API_KEY: "k" },
    repo,
    fakeJudge(accepted, "claude-haiku-5-5").makeJudge,
  );

  expect(result.stdout).toContain("- Modelo: `claude-haiku-5-5`");
  expect(result.stderr).toBe(
    "Revisor: uso de claude-haiku-5-5 · entrada 1200 · caché leída 0 · caché escrita 0 · salida 300 (razonamiento 250) · costo 0.000270 USD\n",
  );
});

test("an exemption without ANTHROPIC_API_KEY is a misconfiguration, not a silent pass", async () => {
  const base = commit({ "package.json": pkg({}), "docs/adr/README.md": "p\n" });
  const head = commit({ "package.json": pkg({ zod: "^4.0.0" }) });
  const judge = fakeJudge(accepted);

  const result = await runReview({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: "Sin ADR: x" }, repo, judge.makeJudge);

  expect(result).toEqual({
    code: 2,
    stdout: "",
    stderr: "Revisor mal configurado: hay una excepción que revisar y falta ANTHROPIC_API_KEY.\n",
  });
  expect(judge.calls).toEqual([]);
});

test("a base without the ADR policy is a misconfiguration", async () => {
  const base = commit({ "package.json": pkg({}) });
  const head = commit({ "package.json": pkg({ zod: "^4.0.0" }) });

  const result = await runReview(
    { BASE_SHA: base, HEAD_SHA: head, PR_BODY: "Sin ADR: x", ANTHROPIC_API_KEY: "k" },
    repo,
    fakeJudge(accepted).makeJudge,
  );

  expect(result).toEqual({ code: 2, stdout: "", stderr: `Revisor mal configurado: no hay docs/adr/README.md en ${base}.\n` });
});

test("a model error is reported, not turned into a verdict", async () => {
  const base = commit({ "package.json": pkg({}), "docs/adr/README.md": "p\n" });
  const head = commit({ "package.json": pkg({ zod: "^4.0.0" }) });

  const result = await runReview(
    { BASE_SHA: base, HEAD_SHA: head, PR_BODY: "Sin ADR: x", ANTHROPIC_API_KEY: "k" },
    repo,
    fakeJudge(new Error("429 rate limited")).makeJudge,
  );

  expect(result).toEqual({ code: 2, stdout: "", stderr: "Revisor: no se pudo consultar el modelo: 429 rate limited\n" });
});

test("G3 misconfiguration is passed through", async () => {
  const result = await runReview({ HEAD_SHA: "abc" }, repo, fakeJudge(accepted).makeJudge);

  expect(result).toEqual({ code: 2, stdout: "", stderr: "G3 mal configurado: faltan BASE_SHA y HEAD_SHA en el entorno.\n" });
});
