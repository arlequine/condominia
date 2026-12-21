// Living documentation: every implemented scenario of every spec has a test with its exact name,
// and no test names a scenario its spec does not have. Replaces the manual `diff` of S3.
//
// Conventions read here:
//   - specs/hu-NN-*.md lists its scenarios as `Escenario N: <name> (<rules>)` inside ```gherkin blocks.
//   - Its tests live in src/**/hu-NN.test.ts as `test("Escenario N: <name>", …)`, at the start of a line
//     (a commented-out test does not count). `it(`, single quotes and template strings are not recognized:
//     tests named that way fail "every implemented scenario has a test".
//   - A spec header row `| Escenarios implementados | 1, 3–5 |` limits which ones must have a test.
//     Without that row, all of them must.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "vitest";

const ROOT = join(import.meta.dirname, "..");

interface Scenario {
  number: number;
  title: string; // "Escenario N: <name>", without the rules in parentheses
}

function scenariosOf(spec: string): Scenario[] {
  const blocks = [...spec.matchAll(/```gherkin\n([\s\S]*?)```/g)].map((m) => m[1] ?? "");
  return blocks.flatMap((block) =>
    [...block.matchAll(/^Escenario (\d+): (.+?)(?: \([^()]*\))?$/gm)].map((m) => ({
      number: Number(m[1]),
      title: `Escenario ${m[1]}: ${m[2]}`,
    })),
  );
}

/** "1, 3–5" → {1, 3, 4, 5}. Accepts "-" or "–" in ranges. */
function implementedOf(spec: string): Set<number> | null {
  const row = spec.match(/^\| Escenarios implementados \| ([^|]+) \|/m);
  if (!row?.[1]) return null;
  const numbers = row[1].split(",").flatMap((part) => {
    const [from, to = from] = part.trim().split(/[-–]/).map(Number);
    assert.ok(Number.isInteger(from) && Number.isInteger(to), `rango no válido: "${part.trim()}"`);
    return Array.from({ length: to! - from! + 1 }, (_, i) => from! + i);
  });
  return new Set(numbers);
}

function filesUnder(dir: string, match: (name: string) => boolean): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && match(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

function scenarioTestsIn(file: string): string[] {
  // Line-anchored: a commented-out test (`// test("Escenario 2: …"`) must not count as present.
  return [...readFileSync(file, "utf8").matchAll(/^\s*test\("(Escenario \d+: [^"]+)"/gm)].map((m) => m[1] ?? "");
}

const specs = filesUnder(join(ROOT, "specs"), (name) => /^hu-\d+-.*\.md$/.test(name));

describe("specs ↔ tests", () => {
  test("there is at least one spec", () => {
    assert.ok(specs.length > 0);
  });

  for (const specFile of specs) {
    const story = specFile.match(/(hu-\d+)-/)?.[1] ?? "";
    describe(story, () => {
      const spec = readFileSync(specFile, "utf8");
      const scenarios = scenariosOf(spec);
      const testFiles = filesUnder(join(ROOT, "src"), (name) => name === `${story}.test.ts`);
      const testNames = testFiles.flatMap(scenarioTestsIn);
      const implemented = implementedOf(spec) ?? new Set(scenarios.map((s) => s.number));

      test("scenarios are numbered 1..N with no gaps or repeats", () => {
        assert.deepEqual(
          scenarios.map((s) => s.number),
          scenarios.map((_, i) => i + 1),
        );
      });

      test("has exactly one test file", () => {
        assert.equal(testFiles.length, 1, `se esperaba un src/**/${story}.test.ts`);
      });

      test("every implemented scenario has a test with its exact name", () => {
        const missing = scenarios.filter((s) => implemented.has(s.number) && !testNames.includes(s.title));
        assert.deepEqual(
          missing.map((s) => s.title),
          [],
        );
      });

      test("every scenario test names a scenario of the spec, once", () => {
        const titles = new Set(scenarios.map((s) => s.title));
        assert.deepEqual(
          testNames.filter((name) => !titles.has(name)),
          [],
        );
        assert.equal(new Set(testNames).size, testNames.length, "hay tests de escenario repetidos");
      });

      test("every declared scenario exists in the spec", () => {
        const numbers = new Set(scenarios.map((s) => s.number));
        assert.deepEqual(
          [...implemented].filter((n) => !numbers.has(n)),
          [],
        );
      });

      test("every scenario with a test is declared as implemented", () => {
        const undeclared = scenarios.filter((s) => testNames.includes(s.title) && !implemented.has(s.number));
        assert.deepEqual(
          undeclared.map((s) => s.title),
          [],
        );
      });
    });
  }
});
