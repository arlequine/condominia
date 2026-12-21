// docs/stack.md is where people and agents learn what the project uses. An outdated index is worse than none, so
// it has to name the same packages as package.json.
//
// It checks names and links: whether the advice in a row is still right is for the reader to judge.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "vitest";

const ROOT = join(import.meta.dirname, "..");

/** The `packages` in the "Usamos" column: the second one of every table. */
function packagesIn(markdown: string): string[] {
  return markdown
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .flatMap((line) => [...(line.split("|")[2] ?? "").matchAll(/`([^`]+)`/g)].map((match) => match[1] ?? ""));
}

const linksIn = (markdown: string): string[] => [...markdown.matchAll(/\]\(([^)#]+)\)/g)].map((match) => match[1] ?? "");

describe("docs/stack.md is up to date", () => {
  const stack = readFileSync(join(ROOT, "docs/stack.md"), "utf8");
  const { dependencies, devDependencies } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  // @types/* only follow their package: nobody chooses them.
  const installed = Object.keys({ ...dependencies, ...devDependencies }).filter((name) => !name.startsWith("@types/"));

  test("it names every package of package.json, and no other", () => {
    assert.deepEqual([...new Set(packagesIn(stack))].sort(), installed.sort());
  });

  test("its links lead to files that exist", () => {
    const links = linksIn(stack);
    assert.ok(links.length > 0);
    assert.deepEqual(
      links.filter((link) => !existsSync(join(ROOT, "docs", link))),
      [],
    );
  });
});

describe("what the rule sees", () => {
  test.each([
    ["| Web | `next` y `react` | Páginas |", ["next", "react"]],
    ["| Datos | `pg` | Consultas | `prisma` |", ["pg"]],
    ["| Base | PostgreSQL | Datos |", []],
    ["Antes de usar `prisma`, lee esto", []],
  ])("packages: %s", (markdown, expected) => {
    assert.deepEqual(packagesIn(markdown), expected);
  });
});
