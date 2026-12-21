import { execFileSync } from "node:child_process";
import type { RunResult } from "../adr/run.ts";
import { checkMigrations, isMigration } from "./check.ts";
import type { MigrationChange, Problem } from "./check.ts";

/** Same exit codes and environment as G3 (../adr/run.ts): 0 allowed, 1 not allowed, 2 misconfigured. */
export function run(env: Record<string, string | undefined>, cwd: string = process.cwd()): RunResult {
  const base = env["BASE_SHA"];
  const head = env["HEAD_SHA"];
  if (!base || !head) return misconfigured("faltan BASE_SHA y HEAD_SHA en el entorno.");

  const git = (...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  let changes: MigrationChange[];
  try {
    // Without renames: the old name is a deleted migration, and the new one, an added one.
    changes = git("diff", "--name-status", "--no-renames", `${base}...${head}`)
      .trimEnd()
      .split("\n")
      .map((line) => ({ isNew: line.startsWith("A"), path: line.slice(line.indexOf("\t") + 1) }))
      .filter(({ path }) => isMigration(path))
      .map(({ isNew, path }) => ({ path, added: isNew ? git("show", `${head}:${path}`) : null }));
  } catch {
    return misconfigured(`git no pudo comparar ${base}...${head}.`);
  }

  const result = checkMigrations(changes, env["PR_BODY"] ?? "");
  switch (result.kind) {
    case "safe":
      return ok(result.count === 0 ? "Migraciones: el PR no trae ninguna." : `Migraciones: ${result.count}, y no pierden datos.`);
    case "exempted":
      return ok(`Migraciones: hay cambios no aditivos, por excepción declarada: «${result.reason}». Revísala.\n${list(result.problems)}`);
    case "unsafe":
      return {
        code: 1,
        stdout: "",
        stderr: [
          "Migraciones: el PR trae cambios que no son aditivos.",
          list(result.problems),
          "Hazlo en dos pasos (primero añadir, borrar en otro PR) o añade una línea en la descripción del PR: «Migración no aditiva: <motivo>».",
          "",
        ].join("\n"),
      };
  }
}

function list(problems: Problem[]): string {
  return problems.map(({ path, reason }) => `- ${path}: ${reason}`).join("\n");
}

function ok(message: string): RunResult {
  return { code: 0, stdout: `${message}\n`, stderr: "" };
}

function misconfigured(message: string): RunResult {
  return { code: 2, stdout: "", stderr: `Control de migraciones mal configurado: ${message}\n` };
}
