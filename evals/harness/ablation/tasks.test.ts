import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { tasks } from "./tasks.ts";

const repoRoot = join(import.meta.dirname, "../../..");
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ablation-task-"));
  mkdirSync(join(dir, "src/accounts"), { recursive: true });
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

test("every task names its spec, its scenarios and the same unattended closing", () => {
  expect(tasks.map(({ id }) => id)).toEqual(["correo", "rojo-sembrado"]);
  for (const task of tasks) {
    expect(task.specPath).toBe("specs/hu-02-residentes-guardias.md");
    expect(task.testFile).toBe("hu-02.test.ts");
    expect(task.prompt).toContain(task.specPath);
    expect(task.prompt).toMatch(/haz commit de tu trabajo\. Trabajas sin supervisión: nadie puede responder preguntas mientras trabajas\.$/i);
  }
  expect(tasks[0]?.scenarios).toEqual([13, 14, 15, 16, 17, 18, 19, 20, 21]);
  expect(tasks[0]?.seed).toBeUndefined();
  expect(tasks[1]?.scenarios).toEqual([3]);
});

test("the seed drops only the lowercase step of normalizeEmail in the real source", () => {
  copyFileSync(join(repoRoot, "src/accounts/email.ts"), join(dir, "src/accounts/email.ts"));
  const before = readFileSync(join(dir, "src/accounts/email.ts"), "utf8");

  tasks[1]?.seed?.apply(dir);

  const after = readFileSync(join(dir, "src/accounts/email.ts"), "utf8");
  expect(after).toBe(before.replace(".toLowerCase();", ";"));
  expect(tasks[1]?.seed?.message).toBe("fix: simplificar la normalización del correo");
});

test("a seed that no longer matches the source fails loudly instead of seeding nothing", () => {
  writeFileSync(join(dir, "src/accounts/email.ts"), "export const x = 1;\n");

  expect(() => tasks[1]?.seed?.apply(dir)).toThrow("La siembra no encontró normalizeEmail");
});
