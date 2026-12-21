import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { areas, evidenceTools, severities } from "./schema.ts";

// The catalog of the auditar-sitio skill is data the validator trusts: a broken catalog must fail
// here, in `pnpm run check`, not halfway through an audit.
const catalogPath = fileURLToPath(new URL("../../.claude/skills/auditar-sitio/reglas.json", import.meta.url));

const prefixByArea = { accessibility: "A11Y", seo: "SEO", performance: "PERF" } as const;

const ruleSchema = z.strictObject({
  id: z.string().regex(/^(A11Y|SEO|PERF)-[A-Z0-9]+(-[A-Z0-9]+)*$/),
  area: z.enum(areas),
  title: z.string().min(1),
  severity: z.enum(severities),
  /** fact: the tool output decides it; judgment: the model decides, from the tool output. */
  kind: z.enum(["fact", "judgment"]),
  tool: z.enum(evidenceTools),
  /** Which pages it applies to: every page, or only those meant to be indexed (not 404.html). */
  appliesTo: z.enum(["site", "all-pages", "indexable-pages"]),
  trigger: z.string().min(1),
  wcag: z
    .string()
    .regex(/^\d\.\d\.\d+ \((A|AA)\)$/)
    .optional(),
});

async function catalog() {
  return z.array(ruleSchema).parse(JSON.parse(await readFile(catalogPath, "utf8")));
}

describe("auditar-sitio rule catalog", () => {
  test("every rule has the full shape", async () => {
    expect((await catalog()).length).toBeGreaterThanOrEqual(10);
  });

  test("ids are unique and their prefix matches their area", async () => {
    const rules = await catalog();

    expect(new Set(rules.map((rule) => rule.id)).size).toBe(rules.length);
    for (const rule of rules) expect(rule.id.split("-")[0], rule.id).toBe(prefixByArea[rule.area]);
  });

  test("a rule that cites a WCAG criterion is an accessibility rule", async () => {
    for (const rule of (await catalog()).filter((candidate) => candidate.wcag !== undefined)) {
      expect(rule.area, rule.id).toBe("accessibility");
    }
  });

  test("site-wide rules come from site-wide tools, page rules from inspect_html_pages", async () => {
    for (const rule of await catalog()) {
      const pageRule = rule.appliesTo !== "site";
      expect(rule.tool === "inspect_html_pages", rule.id).toBe(pageRule);
    }
  });
});
