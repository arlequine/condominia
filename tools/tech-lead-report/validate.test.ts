import { describe, expect, test } from "vitest";
import { makeSite } from "../site-inspector/test-support.ts";
import { gradeFor, validateReport, type RuleCatalog } from "./validate.ts";

const rules: RuleCatalog = [
  { id: "SEO-SITEMAP", area: "seo" },
  { id: "A11Y-IMG-ALT", area: "accessibility" },
  { id: "PERF-BUNDLE-SIZE", area: "performance" },
];

const sitemapMissing = {
  id: "TL-001",
  severity: "blocker",
  area: "seo",
  rule: "SEO-SITEMAP",
  evidence: { tool: "read_sitemap", detail: "sitemap.found es false" },
  recommendation: "Publicar /sitemap.xml y declararlo en robots.txt.",
};
const heavyBundle = {
  id: "TL-002",
  severity: "major",
  area: "performance",
  rule: "PERF-BUNDLE-SIZE",
  evidence: { tool: "list_public_assets", path: "assets/app.js", detail: "435 KB sin dividir" },
  recommendation: "Dividir el bundle por ruta.",
};
const missingAlt = {
  id: "TL-003",
  severity: "minor",
  area: "accessibility",
  rule: "A11Y-IMG-ALT",
  evidence: { tool: "list_public_assets", path: "index.html", detail: "<img> sin alt" },
  recommendation: "Añadir alt descriptivo.",
};

function report(overrides: Record<string, unknown> = {}) {
  return {
    site: "arlequin-dev",
    inspected: true,
    limitations: [],
    findings: [sitemapMissing, heavyBundle, missingAlt],
    grade: "C",
    ...overrides,
  };
}

async function validate(candidate: unknown): Promise<string[]> {
  const siteRoot = await makeSite({ "index.html": "<!doctype html>", "assets/app.js": "x" });
  return validateReport(candidate, { siteRoot, rules });
}

describe("gradeFor: the grade is a function of the findings, never an opinion", () => {
  const finding = (severity: string) => ({ severity });

  test.each([
    ["no findings", "A", [], true],
    ["only minor findings", "A", ["minor", "minor"], true],
    ["a major finding", "B", ["major", "minor"], true],
    ["one blocker", "C", ["blocker", "major"], true],
    ["two blockers", "C", ["blocker", "blocker"], true],
    ["three blockers", "D", ["blocker", "blocker", "blocker"], true],
    ["a site that could not be inspected", "D", [], false],
  ])("%s → %s", (_case, expected, severities, inspected) => {
    expect(gradeFor((severities as string[]).map(finding) as never, inspected as boolean)).toBe(expected);
  });
});

describe("validateReport", () => {
  test("a consistent report has no errors", async () => {
    expect(await validate(report())).toEqual([]);
  });

  test("a report without findings is valid when its grade is A", async () => {
    expect(await validate(report({ findings: [], grade: "A" }))).toEqual([]);
  });

  test("accepts the facts of inspect_html_pages as evidence", async () => {
    const htmlFinding = { ...missingAlt, evidence: { tool: "inspect_html_pages", path: "index.html", detail: "imagesWithoutAlt: [/logo.svg]" } };

    expect(await validate(report({ findings: [sitemapMissing, heavyBundle, htmlFinding] }))).toEqual([]);
  });

  test("declares the limits of the audit, such as what static analysis cannot see", async () => {
    const limitations = ["Análisis estático: el contenido que pinta JavaScript no se auditó."];

    expect(await validate(report({ limitations }))).toEqual([]);
  });

  test.each([
    ["missing", undefined, "Esquema: limitations es obligatorio."],
    ["with a blank entry", ["  "], /^Esquema: limitations\[0\] no es válido \(.+\)\.$/],
  ])("rejects limitations %s: an audit always says what it did not cover", async (_case, limitations, expected) => {
    const { limitations: _dropped, ...withoutLimitations } = report();
    const candidate = limitations === undefined ? withoutLimitations : { ...withoutLimitations, limitations };

    const errors = await validate(candidate);

    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(expected);
  });

  test("findings of the same severity can go in any order", async () => {
    const anotherBlocker = { ...sitemapMissing, id: "TL-004" };

    expect(await validate(report({ findings: [sitemapMissing, anotherBlocker, missingAlt] }))).toEqual([]);
  });

  test("reports schema errors with the path of the offending field", async () => {
    const { recommendation: _dropped, ...withoutRecommendation } = heavyBundle;

    const errors = await validate(report({ findings: [sitemapMissing, withoutRecommendation] }));

    expect(errors).toEqual(["Esquema: findings[1].recommendation es obligatorio."]);
  });

  test.each([
    ["an unknown severity", { severity: "critical" }, "severity"],
    ["an id without the TL-NNN format", { id: "1" }, "id"],
    ["an id with a prefix", { id: "xTL-001" }, "id"],
    ["an id with extra digits", { id: "TL-0011" }, "id"],
    ["an empty recommendation", { recommendation: "" }, "recommendation"],
    ["a blank recommendation", { recommendation: "   " }, "recommendation"],
    ["an evidence without detail", { evidence: { tool: "read_sitemap", detail: "" } }, "evidence.detail"],
    ["evidence from an unknown tool", { evidence: { tool: "curl", detail: "x" } }, "evidence.tool"],
  ])("rejects %s", async (_case, change, field) => {
    const errors = await validate(report({ findings: [{ ...sitemapMissing, ...change }] }));

    expect(errors).toHaveLength(1);
    // A present but invalid value is "no es válido (<zod reason in Spanish>)", never "es obligatorio".
    expect(errors[0]).toMatch(new RegExp(`^Esquema: findings\\[0\\]\\.${field.replace(".", "\\.")} no es válido \\(.+\\)\\.$`));
  });

  test.each([
    ["a string", "not a report"],
    ["null", null],
    ["an array", [report()]],
  ])("a report that is %s is a single schema error", async (_case, candidate) => {
    expect(await validate(candidate)).toEqual(["Esquema: el reporte debe ser un objeto JSON."]);
  });

  test("rejects a declared grade that does not follow from the findings", async () => {
    expect(await validate(report({ grade: "B" }))).toEqual([
      "La nota declarada es B, pero según los hallazgos es C.",
    ]);
  });

  test("rejects findings that are not ordered from blocker to minor", async () => {
    const errors = await validate(report({ findings: [heavyBundle, sitemapMissing, missingAlt] }));

    expect(errors).toEqual(["Los hallazgos deben ir de bloqueante a menor: TL-001 (blocker) va después de TL-002 (major)."]);
  });

  test("rejects duplicated finding ids", async () => {
    const errors = await validate(report({ findings: [sitemapMissing, { ...heavyBundle, id: "TL-001" }, missingAlt] }));

    expect(errors).toEqual(["El id TL-001 está repetido."]);
  });

  test("rejects a rule that is not in the catalog", async () => {
    const errors = await validate(report({ findings: [{ ...sitemapMissing, rule: "SEO-INVENTED" }], grade: "C" }));

    expect(errors).toEqual(["TL-001: la regla SEO-INVENTED no existe en el catálogo."]);
  });

  test("rejects a finding whose area does not match its rule", async () => {
    const errors = await validate(report({ findings: [{ ...sitemapMissing, area: "performance" }], grade: "C" }));

    expect(errors).toEqual(["TL-001: la regla SEO-SITEMAP es del área seo, no performance."]);
  });

  test.each([
    ["a file the site does not publish", "assets/missing.js"],
    ["a path that leaves the site root", "../secret.txt"],
  ])("rejects evidence that points to %s", async (_case, path) => {
    const errors = await validate(
      report({ findings: [{ ...heavyBundle, evidence: { ...heavyBundle.evidence, path } }], grade: "B" }),
    );

    expect(errors).toEqual([`TL-002: la evidencia cita ${path}, que el sitio no publica.`]);
  });

  test("is an error, not a crash, when the site root cannot be read", async () => {
    const errors = await validateReport(report(), { siteRoot: "/nonexistent/site", rules });

    expect(errors).toEqual(["No se pudo leer la raíz del sitio: /nonexistent/site"]);
  });

  test("reports every problem at once, so the agent can fix them in one pass", async () => {
    const errors = await validate(
      report({ findings: [missingAlt, { ...sitemapMissing, rule: "SEO-INVENTED" }], grade: "A" }),
    );

    expect(errors).toEqual([
      "Los hallazgos deben ir de bloqueante a menor: TL-001 (blocker) va después de TL-003 (minor).",
      "TL-001: la regla SEO-INVENTED no existe en el catálogo.",
      "La nota declarada es A, pero según los hallazgos es C.",
    ]);
  });
});
