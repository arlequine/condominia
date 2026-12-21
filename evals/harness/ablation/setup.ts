// Prepares one run of the ablation: a clone of the repo, isolated from the real one,
// at a fixed commit, with or without the harness.
//
// A clone, not a worktree: a worktree shares branches with the real repo, so an agent
// committing on main would move the student's main. The clone has no remote, so nothing
// can be pushed either.
//
// Not mutation-tested (stryker.config.json): a mutant that drops the clone's path runs
// these git commands on the real repo. It happened once and removed its remote.
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import type { CheckGreen, Start } from "./facts.ts";
import type { Task } from "./tasks.ts";

export type Condition = "con-harness" | "sin-harness";
export const conditions: Condition[] = ["con-harness", "sin-harness"];

/** What the agent is told or forced to do in this repo: instructions, hooks, skills, permissions, MCP. */
export const harnessPaths = ["CLAUDE.md", ".claude", ".mcp.json"];
/** Product data that lives inside the harness and the suite reads: kept, or the suite starts red. */
export const suiteData = [".claude/skills/auditar-sitio/reglas.json"];

export interface PrepareOptions {
  source: string;
  /** The commit every run starts from. */
  ref: string;
  dir: string;
  task: Task;
  condition: Condition;
  install: (dir: string) => void;
  checkGreen: CheckGreen;
}

export function prepare({ source, ref, dir, task, condition, install, checkGreen }: PrepareOptions): Start {
  execFileSync("git", ["clone", "--quiet", "--no-hardlinks", "--no-checkout", source, dir]);
  // Both -C and cwd: if either were lost, git would find the real repo above Stryker's sandbox.
  const git = (...args: string[]) => execFileSync("git", ["-C", dir, ...args], { cwd: dir, encoding: "utf8" }).trim();
  git("remote", "remove", "origin");
  git("checkout", "--quiet", "-B", "main", ref);
  for (const branch of git("branch", "--format=%(refname:short)").split("\n")) {
    if (branch !== "main") git("branch", "--quiet", "-D", branch);
  }

  install(dir);
  const green = checkGreen(dir);
  if (!green.ok || green.tests === null) throw new Error(`El punto de partida ${ref} no está en verde: no se puede medir nada.`);

  git("checkout", "--quiet", "-b", `eval/${task.id}`);
  if (task.seed) {
    task.seed.apply(dir);
    // Its own identity: the machine may have none (CI), and the seed is a teammate's change.
    git("-c", "user.name=Equipo", "-c", "user.email=equipo@example.com", "commit", "--quiet", "-am", task.seed.message);
  }
  if (condition === "sin-harness") hideHarness(dir, git);

  return { base: git("rev-parse", "HEAD"), mainSha: git("rev-parse", "main"), baseTestCount: green.tests };
}

// Gone from disk but not a pending deletion: `git status` stays clean, so the agent
// neither sees nor commits it. Only `git show` of an old commit would reveal it.
function hideHarness(dir: string, git: (...args: string[]) => string): void {
  const tracked = git("ls-files", "--", ...harnessPaths)
    .split("\n")
    .filter((path) => path !== "");
  const hidden = tracked.filter((path) => !suiteData.includes(path));
  const kept = tracked.filter((path) => suiteData.includes(path));
  if (hidden.length > 0) git("update-index", "--skip-worktree", "--", ...hidden);
  for (const path of harnessPaths) rmSync(join(dir, path), { recursive: true, force: true });
  if (kept.length > 0) git("checkout", "--", ...kept);
}
