import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { run } from "./run.ts";

let repo: string;
const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: repo, encoding: "utf8" }).trim();
const commit = (files: Record<string, string> = {}) => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), content);
  }
  git("add", "-A");
  git("commit", "-q", "--allow-empty", "-m", "x");
  return git("rev-parse", "HEAD");
};
const FIRST = "database/migrations/0000_first.sql";
const SECOND = "database/migrations/0001_second.sql";
const HOW = "Hazlo en dos pasos (primero añadir, borrar en otro PR) o añade una línea en la descripción del PR: «Migración no aditiva: <motivo>».";

let base: string;
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "migrations-guardrail-"));
  git("init", "-q", "-b", "main");
  base = commit({ [FIRST]: "create table a (id int);" });
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

const runOn = (head: string, body?: string) => run({ BASE_SHA: base, HEAD_SHA: head, PR_BODY: body }, repo);

test("a PR without migrations passes", () => {
  expect(runOn(commit({ "src/a.sql": "drop table a;" }))).toEqual({ code: 0, stdout: "Migraciones: el PR no trae ninguna.\n", stderr: "" });
});

test("a PR that only adds passes", () => {
  expect(runOn(commit({ [SECOND]: "create table b (id int);" }))).toEqual({ code: 0, stdout: "Migraciones: 1, y no pierden datos.\n", stderr: "" });
});

test("a PR that loses data fails, and says how to go on", () => {
  expect(runOn(commit({ [SECOND]: "drop table a;" }))).toEqual({
    code: 1,
    stdout: "",
    stderr: `Migraciones: el PR trae cambios que no son aditivos.\n- ${SECOND}: borra\n${HOW}\n`,
  });
});

test("editing, deleting or renaming an existing one fails", () => {
  expect(runOn(commit({ [FIRST]: "create table a (id bigint);" })).code).toBe(1);
  git("reset", "-q", "--hard", base);
  rmSync(join(repo, FIRST));
  expect(runOn(commit()).code).toBe(1);
  git("reset", "-q", "--hard", base);
  renameSync(join(repo, FIRST), join(repo, SECOND));
  const renamed = runOn(commit());
  expect(renamed.code).toBe(1);
  expect(renamed.stderr).toContain(`- ${FIRST}: ya existía`);
});

test("every problem has its line", () => {
  expect(runOn(commit({ [SECOND]: "drop table a; truncate b;" })).stderr).toContain(`- ${SECOND}: borra\n- ${SECOND}: vacía una tabla\n`);
});

test("a declared exemption passes, but it is seen", () => {
  expect(runOn(commit({ [SECOND]: "drop table a;" }), "Migración no aditiva: nadie la usa")).toEqual({
    code: 0,
    stdout: `Migraciones: hay cambios no aditivos, por excepción declarada: «nadie la usa». Revísala.\n- ${SECOND}: borra\n`,
    stderr: "",
  });
});

test("without commits to compare, it does not pass by default", () => {
  const missing = { code: 2, stdout: "", stderr: "Control de migraciones mal configurado: faltan BASE_SHA y HEAD_SHA en el entorno.\n" };
  expect(run({ HEAD_SHA: base }, repo)).toEqual(missing);
  expect(run({ BASE_SHA: base }, repo)).toEqual(missing);
  expect(runOn("nope")).toEqual({ code: 2, stdout: "", stderr: `Control de migraciones mal configurado: git no pudo comparar ${base}...nope.\n` });
});
