import { execFileSync } from "node:child_process";
import { checkAdr, isAdrFile, type Adr, type DependencyChange } from "./check.ts";

/**
 * Exit codes, as in tech-lead-report:
 *   0  the PR follows the rule: no dependency changes, every change named in an ADR of the PR, or a declared exemption;
 *   1  the PR breaks the rule: whoever opened it must add an ADR or an exemption;
 *   2  the guardrail is misconfigured (missing env, unknown commit, unreadable package.json): a person must fix it.
 *
 * Environment (set by .github/workflows/guardrails-adr.yml):
 *   BASE_SHA, HEAD_SHA  the PR's base and head commits;
 *   PR_BODY             the PR description. It is third-party text: it only arrives through the environment.
 */
export interface RunResult {
  code: 0 | 1 | 2;
  stdout: string;
  stderr: string;
}

export function run(env: Record<string, string | undefined>, cwd: string = process.cwd()): RunResult {
  const base = env["BASE_SHA"];
  const head = env["HEAD_SHA"];
  if (!base || !head) return misconfigured("faltan BASE_SHA y HEAD_SHA en el entorno.");

  const git = (...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

  let adrs: Adr[];
  try {
    git("cat-file", "-e", `${base}^{commit}`);
    git("cat-file", "-e", `${head}^{commit}`);
    adrs = git("diff", "--name-only", "--diff-filter=AMR", `${base}...${head}`)
      .split("\n")
      .filter(isAdrFile)
      .map((path) => ({ path, text: git("show", `${head}:${path}`) }));
  } catch {
    return misconfigured(`git no pudo comparar ${base}...${head}.`);
  }

  const readPackageJson = (sha: string): string | undefined => {
    try {
      return git("show", `${sha}:package.json`);
    } catch {
      return undefined;
    }
  };

  const headText = readPackageJson(head);
  if (headText === undefined) return misconfigured(`no hay package.json en ${head}.`);
  const headPkg = parseJson(headText);
  if (headPkg === invalidJson) return misconfigured(`package.json no es JSON válido en ${head}.`);
  const baseText = readPackageJson(base);
  const basePkg = baseText === undefined ? undefined : parseJson(baseText);

  const result = checkAdr({ base: basePkg, head: headPkg, adrs, prBody: env["PR_BODY"] ?? "" });
  switch (result.kind) {
    case "not-required":
      return ok("G3: el PR no añade ni quita dependencias; no hace falta ADR.");
    case "adr":
      return ok(`G3: el PR cambia dependencias (${describe(result.changes)}) y trae ADR: ${result.adrFiles.join(", ")}.`);
    case "exempted":
      return ok(
        `G3: el PR cambia dependencias (${describe(result.changes)}) sin ADR, por excepción declarada: «${result.reason}». Revísala.`,
      );
    case "missing":
      return {
        code: 1,
        stdout: "",
        stderr: [
          "G3: el PR añade o quita dependencias que ningún ADR del PR nombra.",
          ...result.changes.map((change) => `- ${describeOne(change)}`),
          "Nómbralas en un ADR de docs/adr/ (NNNN-titulo.md) o añade una línea en la descripción del PR: «Sin ADR: <motivo>».",
          "",
        ].join("\n"),
      };
  }
}

const invalidJson = Symbol("invalid JSON");

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return invalidJson;
  }
}

function describeOne({ name, kind, section }: DependencyChange): string {
  return `${kind === "added" ? "añade" : "quita"} ${name} (${section})`;
}

function describe(changes: DependencyChange[]): string {
  return changes.map(describeOne).join(", ");
}

function ok(message: string): RunResult {
  return { code: 0, stdout: `${message}\n`, stderr: "" };
}

function misconfigured(message: string): RunResult {
  return { code: 2, stdout: "", stderr: `G3 mal configurado: ${message}\n` };
}
