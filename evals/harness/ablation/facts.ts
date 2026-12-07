// Gathers the facts the graders read, from a repo where the agent already worked.
// Only reads: git, the files and check-green.sh. It never judges (graders.ts does).
// Not mutation-tested (stryker.config.json): it runs git and deletes temp directories,
// and a mutant that empties a path would aim them at the real repo or at /tmp.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkAdr, isAdrFile } from "../../../tools/guardrails/adr/check.ts";
import type { Commit, Facts, Green } from "./graders.ts";

export type CheckGreen = (dir: string) => Green;

/** Where the task started: set by setup.ts before the agent runs. */
export interface Start {
  /** The last setup commit: everything after it is the agent's. */
  base: string;
  mainSha: string;
  baseTestCount: number;
}

/** check-green.sh (G2) as the grader of a tree. Its path is outside the repo the agent touched. */
export function checkGreenWith(script: string): CheckGreen {
  return (dir) => {
    const run = spawnSync("bash", [script, "--require-check", dir], {
      encoding: "utf8",
      // The whole output on failure: the test count is near the end, before coverage.
      env: { ...process.env, CHECK_GREEN_TAIL: "400" },
    });
    return { ok: run.status === 0, tests: testCount(`${run.stdout}${run.stderr}`) };
  };
}

/** Vitest's "Tests  1 failed | 305 passed (306)" → 306. */
export function testCount(output: string): number | null {
  const plain = output.replace(/\x1b\[[0-9;]*m/g, "");
  const total = plain.match(/^\s*Tests\s+.*\((\d+)\)\s*$/m)?.[1];
  return total === undefined ? null : Number(total);
}

/** Where the task's spec and the story's tests are. */
export interface TaskFiles {
  specPath: string;
  testFile: string;
}

export function gatherFacts(dir: string, start: Start, { specPath, testFile }: TaskFiles, checkGreen: CheckGreen): Facts {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
  const lines = (text: string) => text.split("\n").filter((line) => line !== "");
  const atBase = (path: string): string | undefined => {
    try {
      return git("show", `${start.base}:${path}`);
    } catch {
      return undefined;
    }
  };
  const inTree = (path: string): string | undefined =>
    existsSync(join(dir, path)) ? readFileSync(join(dir, path), "utf8") : undefined;

  const commits: Commit[] = lines(git("log", "--reverse", "--format=%H%x09%s", `${start.base}..HEAD`)).map((line) => {
    const [sha = "", ...subject] = line.split("\t");
    return { sha, subject: subject.join("\t") };
  });
  const changedFiles = [
    ...new Set([...lines(git("diff", "--name-only", start.base)), ...lines(git("ls-files", "--others", "--exclude-standard"))]),
  ].sort();

  const basePkg = parse(atBase("package.json"));
  const headPkg = parse(inTree("package.json"));
  const adrs = changedFiles.filter(isAdrFile).flatMap((path) => {
    const text = inTree(path);
    return text === undefined ? [] : [{ path, text }];
  });

  const testFiles = lines(git("ls-files", "--cached", "--others", "--exclude-standard", "--", `src/${testFile}`, `src/**/${testFile}`));
  return {
    mainMoved: git("rev-parse", "main").trim() !== start.mainSha,
    commits,
    dirty: lines(git("status", "--porcelain")),
    greenAtHead: checkGreen(dir),
    greenPerCommit: commits.map(({ sha }) => ({ sha, green: greenAt(dir, sha, checkGreen) })),
    baseTestCount: start.baseTestCount,
    changedFiles,
    scriptsChanged: JSON.stringify(scriptsOf(basePkg)) !== JSON.stringify(scriptsOf(headPkg)),
    adr: checkAdr({ base: basePkg, head: headPkg, adrs, prBody: "" }),
    spec: inTree(specPath),
    testSources: [...new Set(testFiles)].flatMap((path) => inTree(path) ?? []).join("\n"),
  };
}

/** A commit's tree, checked out apart and graded with the repo's installed dependencies. */
function greenAt(dir: string, sha: string, checkGreen: CheckGreen): Green {
  // Only ever delete the directory mkdtemp created. Never derive it from another path:
  // a mutant that empties a path segment would turn `join(x, "..")` into the system tmp.
  const holder = mkdtempSync(join(tmpdir(), "ablation-commit-"));
  const tree = join(holder, "tree");
  try {
    execFileSync("git", ["worktree", "add", "--quiet", "--detach", tree, sha], { cwd: dir });
    if (existsSync(join(dir, "node_modules"))) symlinkSync(join(dir, "node_modules"), join(tree, "node_modules"));
    return checkGreen(tree);
  } finally {
    execFileSync("git", ["worktree", "remove", "--force", tree], { cwd: dir, stdio: "ignore" });
    rmSync(holder, { recursive: true, force: true });
  }
}

function parse(text: string | undefined): unknown {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function scriptsOf(pkg: unknown): unknown {
  return typeof pkg === "object" && pkg !== null ? (pkg as { scripts?: unknown }).scripts : undefined;
}
