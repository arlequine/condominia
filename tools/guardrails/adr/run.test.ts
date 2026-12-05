import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { run } from "./run.ts";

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

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "adr-guardrail-"));
  git("init", "-q", "-b", "main");
});

afterEach(() => rmSync(repo, { recursive: true, force: true }));

test("a PR without dependency changes passes", () => {
  const base = commit({ "package.json": pkg({ zod: "^4.0.0" }) });
  const head = commit({ "src/a.ts": "export {};\n" });

  const result = run({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: "" }, repo);

  expect(result).toEqual({ code: 0, stdout: "G3: el PR no añade ni quita dependencias; no hace falta ADR.\n", stderr: "" });
});

test("a PR that adds a dependency without ADR or exemption fails, naming the package", () => {
  const base = commit({ "package.json": pkg({ zod: "^4.0.0" }) });
  const head = commit({ "package.json": pkg({ zod: "^4.0.0", parse5: "^8.0.0" }) });

  const result = run({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: "Sin cambios importantes." }, repo);

  expect(result.code).toBe(1);
  expect(result.stdout).toBe("");
  expect(result.stderr).toBe(
    [
      "G3: el PR añade o quita dependencias que ningún ADR del PR nombra.",
      "- añade parse5 (dependencies)",
      "Nómbralas en un ADR de docs/adr/ (NNNN-titulo.md) o añade una línea en la descripción del PR: «Sin ADR: <motivo>».",
      "",
    ].join("\n"),
  );
});

test("the same PR passes when it brings an ADR", () => {
  const base = commit({ "package.json": pkg({ zod: "^4.0.0", mocha: "^10.0.0" }) });
  commit({ "package.json": pkg({ zod: "^4.0.0" }) });
  const head = commit({ "docs/adr/0007-quitar-mocha.md": "# Quitar mocha\n\nVitest sustituye a mocha.\n" });

  const result = run({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: "" }, repo);

  expect(result).toEqual({
    code: 0,
    stdout: "G3: el PR cambia dependencias (quita mocha (dependencies)) y trae ADR: docs/adr/0007-quitar-mocha.md.\n",
    stderr: "",
  });
});

test("several packages and ADRs are listed, separated by commas", () => {
  const base = commit({ "package.json": pkg({}) });
  const head = commit({
    "package.json": pkg({ "fast-xml-parser": "^5.0.0", parse5: "^8.0.0" }),
    "docs/adr/0005-sitemap.md": "fast-xml-parser\n",
    "docs/adr/0006-html.md": "parse5\n",
  });

  expect(run({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: "" }, repo).stdout).toBe(
    "G3: el PR cambia dependencias (añade fast-xml-parser (dependencies), añade parse5 (dependencies)) y trae ADR: docs/adr/0005-sitemap.md, docs/adr/0006-html.md.\n",
  );
});

test("PR #4: an ADR that does not name the new package does not cover it", () => {
  const base = commit({ "package.json": pkg({}) });
  const head = commit({
    "package.json": pkg({ "fast-xml-parser": "^5.0.0", parse5: "^8.0.0" }),
    "docs/adr/0005-mcp-site-inspector.md": "# MCP\n\nLeemos el sitemap con fast-xml-parser.\n",
  });

  const result = run({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: "" }, repo);

  expect(result.code).toBe(1);
  expect(result.stderr).toBe(
    [
      "G3: el PR añade o quita dependencias que ningún ADR del PR nombra.",
      "- añade parse5 (dependencies)",
      "Nómbralas en un ADR de docs/adr/ (NNNN-titulo.md) o añade una línea en la descripción del PR: «Sin ADR: <motivo>».",
      "",
    ].join("\n"),
  );
});

test("an ADR deleted by the PR does not count", () => {
  const base = commit({ "package.json": pkg({}), "docs/adr/0001-parse5.md": "parse5\n" });
  git("rm", "-q", "docs/adr/0001-parse5.md");
  const head = commit({ "package.json": pkg({ parse5: "^8.0.0" }) });

  expect(run({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: "" }, repo).code).toBe(1);
});

test("the same PR passes with a reasoned exemption, which stays visible for review", () => {
  const base = commit({ "package.json": pkg({}) });
  const head = commit({ "package.json": pkg({ parse5: "^8.0.0" }) });

  const result = run({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: "Sin ADR: parser estándar y sustituible" }, repo);

  expect(result).toEqual({
    code: 0,
    stdout:
      "G3: el PR cambia dependencias (añade parse5 (dependencies)) sin ADR, por excepción declarada: «parser estándar y sustituible». Revísala.\n",
    stderr: "",
  });
});

test("a package.json created by the PR counts every package as added", () => {
  const base = commit({ "README.md": "x\n" });
  const head = commit({ "package.json": pkg({ zod: "^4.0.0" }) });

  expect(run({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: "" }, repo).code).toBe(1);
});

test("a missing PR_BODY is an empty description, not a misconfiguration", () => {
  const base = commit({ "package.json": pkg({}) });
  const head = commit({ "package.json": pkg({ zod: "^4.0.0" }) });

  expect(run({ BASE_SHA: base, HEAD_SHA: head }, repo).code).toBe(1);
});

test("without BASE_SHA or HEAD_SHA the harness is misconfigured", () => {
  expect(run({ HEAD_SHA: "abc" }, repo)).toEqual({
    code: 2,
    stdout: "",
    stderr: "G3 mal configurado: faltan BASE_SHA y HEAD_SHA en el entorno.\n",
  });
  expect(run({ BASE_SHA: "abc" }, repo).code).toBe(2);
});

test("a commit that git cannot find is a misconfiguration, not a pass", () => {
  const head = commit({ "package.json": pkg({}) });

  const result = run({ BASE_SHA: "0000000000000000000000000000000000000000", HEAD_SHA: head, PR_BODY: "" }, repo);

  expect(result.code).toBe(2);
  expect(result.stderr).toMatch(/^G3 mal configurado: git no pudo comparar/);
});

test("an unreadable package.json at the head is a misconfiguration", () => {
  const base = commit({ "package.json": pkg({}) });
  const head = commit({ "package.json": "{ not json" });

  const result = run({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: "" }, repo);

  expect(result).toEqual({ code: 2, stdout: "", stderr: `G3 mal configurado: package.json no es JSON válido en ${head}.\n` });
});

test("a head without package.json is a misconfiguration", () => {
  const base = commit({ "package.json": pkg({}) });
  git("rm", "-q", "package.json");
  const head = commit({});

  expect(run({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: "" }, repo)).toEqual({
    code: 2,
    stdout: "",
    stderr: `G3 mal configurado: no hay package.json en ${head}.\n`,
  });
});
