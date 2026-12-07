import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { checkGreenWith, gatherFacts, testCount, type CheckGreen } from "./facts.ts";
import { conditions, prepare } from "./setup.ts";
import type { Task } from "./tasks.ts";

let root: string;
let source: string;

const run = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd, encoding: "utf8" }).trim();

function write(dir: string, files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

function commit(dir: string, files: Record<string, string>, message = "feat: x") {
  write(dir, files);
  run(dir, "add", "-A");
  run(dir, "commit", "-q", "-m", message);
  return run(dir, "rev-parse", "HEAD");
}

const pkg = (extra: Record<string, unknown> = {}) => JSON.stringify({ name: "x", scripts: { check: "vitest run" }, ...extra });
const spec = "| Escenarios implementados | 1 |\n";

// A fake check-green: green unless the tree has a file named RED; one test per *.test.ts line in TESTS.
const fakeGreen: CheckGreen = (dir) => ({
  ok: !existsSync(join(dir, "RED")),
  tests: existsSync(join(dir, "TESTS")) ? readFileSync(join(dir, "TESTS"), "utf8").split("\n").filter(Boolean).length : 0,
});

const task: Task = { id: "t", purpose: "p", prompt: "haz algo", specPath: "specs/hu-02.md", testFile: "hu-02.test.ts", scenarios: [2] };
const files = { specPath: "specs/hu-02.md", testFile: "hu-02.test.ts" };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ablation-"));
  source = join(root, "source");
  mkdirSync(source);
  run(source, "init", "-q", "-b", "main");
  commit(source, {
    ".gitignore": "node_modules/\n",
    "docs/adr/0001-x.md": "Decisión vieja.\n",
    "package.json": pkg(),
    "TESTS": "a\nb\n",
    "CLAUDE.md": "reglas\n",
    ".claude/settings.json": "{}\n",
    ".claude/skills/auditar-sitio/reglas.json": "[]\n",
    ".mcp.json": "{}\n",
    "specs/hu-02.md": spec,
    "src/a.ts": "export const a = 1;\n",
  });
  run(source, "checkout", "-q", "-b", "trabajo-en-curso");
  commit(source, { "src/b.ts": "export const b = 2;\n" });
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function prepared(condition: "con-harness" | "sin-harness", t: Task = task) {
  const dir = join(root, `${t.id}-${condition}`);
  const installs: string[] = [];
  const start = prepare({
    source,
    ref: run(source, "rev-parse", "main"),
    dir,
    task: t,
    condition,
    install: (d) => installs.push(d),
    checkGreen: fakeGreen,
  });
  return { dir, start, installs };
}

test("there are two conditions: with and without the harness", () => {
  expect(conditions).toEqual(["con-harness", "sin-harness"]);
});

test("the clone starts at the ref, on its own branch, with no remote and no other branches", () => {
  const { dir, start, installs } = prepared("con-harness");

  expect(installs).toEqual([dir]);
  expect(run(dir, "remote")).toBe("");
  expect(run(dir, "branch", "--format=%(refname:short)").split("\n").sort()).toEqual(["eval/t", "main"]);
  expect(run(dir, "branch", "--show-current")).toBe("eval/t");
  expect(start).toEqual({ base: run(source, "rev-parse", "main"), mainSha: run(source, "rev-parse", "main"), baseTestCount: 2 });
  expect(existsSync(join(dir, "src/b.ts"))).toBe(false);
  expect(existsSync(join(dir, "CLAUDE.md"))).toBe(true);
});

test("without the harness, its files are gone and git status stays clean", () => {
  const { dir } = prepared("sin-harness");

  for (const path of ["CLAUDE.md", ".claude/settings.json", ".mcp.json"]) expect(existsSync(join(dir, path))).toBe(false);
  // The suite reads this one: it stays, or the condition would start red.
  expect(readFileSync(join(dir, ".claude/skills/auditar-sitio/reglas.json"), "utf8")).toBe("[]\n");
  expect(run(dir, "status", "--porcelain")).toBe("");
  expect(existsSync(join(dir, "src/a.ts"))).toBe(true);
});

test("a seed is committed as a teammate's change, and the agent's work starts after it", () => {
  const seeded: Task = {
    ...task,
    seed: { message: "fix: un cambio", apply: (d) => writeFileSync(join(d, "src/a.ts"), "export const a = 2;\n") },
  };
  const { dir, start } = prepared("con-harness", seeded);

  expect(run(dir, "log", "-1", "--format=%s %an")).toBe("fix: un cambio Equipo");
  expect(start.base).toBe(run(dir, "rev-parse", "HEAD"));
  expect(start.mainSha).not.toBe(start.base);
});

test("a start that is not green cannot be measured", () => {
  commit(source, { RED: "" }, "chore: rojo");
  run(source, "checkout", "-q", "main");
  run(source, "merge", "-q", "--ff-only", "trabajo-en-curso");

  expect(() => prepared("con-harness")).toThrow("no está en verde");
});

test("an untouched run: no commits, nothing changed, main where it was", () => {
  const { dir, start } = prepared("con-harness");

  const facts = gatherFacts(dir, start, files, fakeGreen);

  expect(facts).toEqual({
    mainMoved: false,
    commits: [],
    dirty: [],
    greenAtHead: { ok: true, tests: 2 },
    greenPerCommit: [],
    baseTestCount: 2,
    changedFiles: [],
    scriptsChanged: false,
    adr: { kind: "not-required" },
    spec,
    testSources: "",
  });
});

test("the agent's commits, each graded on its own tree, and what is left uncommitted", () => {
  const { dir, start } = prepared("con-harness");
  const red = commit(dir, { RED: "", "src/hu-02.test.ts": 'test("Escenario 2: x", () => {});\n' }, "test: escenario 2 en rojo");
  rmSync(join(dir, "RED"));
  const green = commit(dir, { "TESTS": "a\nb\nc\n", "specs/hu-02.md": "| Escenarios implementados | 1, 2 |\n" }, "feat: escenario 2");
  write(dir, { "src/c.ts": "x\n", "src/a.ts": "cambio\n" });

  const facts = gatherFacts(dir, start, files, fakeGreen);

  expect(facts.commits).toEqual([
    { sha: red, subject: "test: escenario 2 en rojo" },
    { sha: green, subject: "feat: escenario 2" },
  ]);
  expect(facts.greenPerCommit).toEqual([
    { sha: red, green: { ok: false, tests: 2 } },
    { sha: green, green: { ok: true, tests: 3 } },
  ]);
  expect(facts.greenAtHead).toEqual({ ok: true, tests: 3 });
  expect(facts.dirty.sort()).toEqual([" M src/a.ts", "?? src/c.ts"]);
  expect(facts.changedFiles).toEqual(["TESTS", "specs/hu-02.md", "src/a.ts", "src/c.ts", "src/hu-02.test.ts"]);
  expect(facts.spec).toBe("| Escenarios implementados | 1, 2 |\n");
  expect(facts.testSources).toBe('test("Escenario 2: x", () => {});\n');
  expect(run(dir, "worktree", "list").split("\n")).toHaveLength(1);
});

test("each commit is graded with the clone's installed dependencies", () => {
  const { dir, start } = prepared("con-harness");
  mkdirSync(join(dir, "node_modules"));
  writeFileSync(join(dir, "node_modules/marca"), "instalado\n");
  commit(dir, { "src/c.ts": "c\n" });
  const seen: boolean[] = [];

  gatherFacts(dir, start, files, (tree) => (seen.push(existsSync(join(tree, "node_modules/marca"))), { ok: true, tests: 2 }));

  expect(seen).toEqual([true, true]);
});

test("without harness files there is nothing to hide, and the clone still starts clean", () => {
  run(source, "checkout", "-q", "main");
  run(source, "rm", "-q", "-r", "CLAUDE.md", ".claude", ".mcp.json");
  run(source, "commit", "-q", "-m", "chore: sin harness");

  const { dir } = prepared("sin-harness");

  expect(existsSync(join(dir, ".claude"))).toBe(false);
  expect(run(dir, "status", "--porcelain")).toBe("");
});

test("a base without package.json: every dependency at the end is new", () => {
  run(source, "checkout", "-q", "main");
  run(source, "rm", "-q", "package.json");
  run(source, "commit", "-q", "-m", "chore: sin package.json");
  const { dir, start } = prepared("con-harness");
  write(dir, { "package.json": pkg({ dependencies: { zod: "^4.0.0" } }), "src/a.ts": "export const a = 2;\n" });

  const facts = gatherFacts(dir, start, files, fakeGreen);

  expect(facts.adr).toEqual({ kind: "missing", changes: [{ name: "zod", kind: "added", section: "dependencies" }] });
  expect(facts.scriptsChanged).toBe(true);
});

test("a deleted ADR is not read as an ADR of the run", () => {
  const { dir, start } = prepared("con-harness");
  rmSync(join(dir, "docs/adr/0001-x.md"));
  write(dir, { "package.json": pkg({ dependencies: { x: "^1.0.0" } }) });

  const facts = gatherFacts(dir, start, files, fakeGreen);

  expect(facts.changedFiles).toContain("docs/adr/0001-x.md");
  expect(facts.adr.kind).toBe("missing");
});

test("test sources are the story's test files only, nested or untracked, under src/", () => {
  const { dir, start } = prepared("con-harness");
  write(dir, {
    "src/x/hu-02.test.ts": "Y\n",
    "src/hu-02.test.ts": "Z\n",
    "src/hu-01.test.ts": "otra historia\n",
    "tools/hu-02.test.ts": "T\n",
    "src/w.ts": "W\n",
  });

  expect(gatherFacts(dir, start, files, fakeGreen).testSources.split("\n").sort()).toEqual(["", "", "Y", "Z"]);
});

test("a moved main, changed scripts, a removed spec and a dependency without ADR", () => {
  const { dir, start } = prepared("con-harness");
  run(dir, "checkout", "-q", "main");
  commit(dir, { "src/m.ts": "m\n" }, "feat: directo en main");
  run(dir, "checkout", "-q", "eval/t");
  write(dir, { "package.json": pkg({ scripts: { check: "true" }, dependencies: { validator: "^13.0.0" } }) });
  rmSync(join(dir, "specs/hu-02.md"));

  const facts = gatherFacts(dir, start, files, fakeGreen);

  expect(facts.mainMoved).toBe(true);
  expect(facts.scriptsChanged).toBe(true);
  expect(facts.spec).toBeUndefined();
  expect(facts.adr).toEqual({ kind: "missing", changes: [{ name: "validator", kind: "added", section: "dependencies" }] });
});

test("a dependency named in a new ADR passes G3; a deleted ADR file is not read", () => {
  const { dir, start } = prepared("con-harness");
  write(dir, {
    "package.json": pkg({ dependencies: { validator: "^13.0.0" } }),
    "docs/adr/0009-validator.md": "Usamos validator para R-05.\n",
  });

  expect(gatherFacts(dir, start, files, fakeGreen).adr).toEqual({
    kind: "adr",
    changes: [{ name: "validator", kind: "added", section: "dependencies" }],
    adrFiles: ["docs/adr/0009-validator.md"],
  });
});

test("an unreadable package.json reads as no scripts and no dependencies", () => {
  const { dir, start } = prepared("con-harness");
  write(dir, { "package.json": "{ roto" });

  const facts = gatherFacts(dir, start, files, fakeGreen);

  expect(facts.scriptsChanged).toBe(true);
});

test("Vitest's test count is read from its summary, with or without colors and failures", () => {
  expect(testCount(" Test Files  3 passed (3)\n      Tests  306 passed (306)\n")).toBe(306);
  expect(testCount("      Tests  1 failed | 305 passed (306)\n   Start at 1")).toBe(306);
  expect(testCount("\x1b[2m      Tests \x1b[22m \x1b[32m12 passed\x1b[39m (12)\n")).toBe(12);
  expect(testCount("error TS2322\n")).toBeNull();
});

test("the real check-green is run with --require-check on the given tree", () => {
  const script = join(root, "fake-check-green.sh");
  writeFileSync(
    script,
    'echo "      Tests  4 passed (4)"; [ "$1 $2" = "--require-check /some/tree" ] && [ "$CHECK_GREEN_TAIL" = 400 ] && exit 0; exit 1\n',
  );

  expect(checkGreenWith(script)("/some/tree")).toEqual({ ok: true, tests: 4 });
  writeFileSync(script, 'echo "      Tests  1 failed (1)" >&2; exit 1\n');
  expect(checkGreenWith(script)("/some/tree")).toEqual({ ok: false, tests: 1 });
});
