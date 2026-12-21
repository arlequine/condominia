import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { makeSite, makeTempDir } from "../site-inspector/test-support.ts";
import { run } from "./run.ts";

const rules = [{ id: "SEO-SITEMAP", area: "seo" }];
const validReport = {
  site: "demo",
  inspected: true,
  limitations: [],
  findings: [
    {
      id: "TL-001",
      severity: "blocker",
      area: "seo",
      rule: "SEO-SITEMAP",
      evidence: { tool: "read_sitemap", detail: "sitemap.found es false" },
      recommendation: "Publicar /sitemap.xml.",
    },
  ],
  grade: "C",
};

async function setup(report: unknown = validReport, rulesContent: unknown = rules) {
  const dir = await makeTempDir();
  const siteRoot = await makeSite({ "index.html": "<!doctype html>" });
  const reportPath = join(dir, "demo.json");
  const rulesPath = join(dir, "rules.json");
  await writeFile(reportPath, typeof report === "string" ? report : JSON.stringify(report));
  await writeFile(rulesPath, JSON.stringify(rulesContent));
  return { reportPath, rulesPath, siteRoot };
}

describe("validate-report CLI", () => {
  test("a valid report exits 0 and says so on stdout", async () => {
    const { reportPath, rulesPath, siteRoot } = await setup();

    const result = await run([reportPath, "--rules", rulesPath, "--root", siteRoot], {});

    expect(result).toEqual({ code: 0, stdout: `Reporte válido: ${reportPath}\n`, stderr: "" });
  });

  test("an invalid report exits 1 and lists every error on stderr", async () => {
    const { reportPath, rulesPath, siteRoot } = await setup({ ...validReport, grade: "A", site: "" });

    const result = await run([reportPath, "--rules", rulesPath, "--root", siteRoot], {});

    expect(result.code).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toMatch(new RegExp(`^Reporte inválido: ${reportPath}\n- Esquema: site no es válido .+\n$`));
  });

  test("lists one line per semantic error", async () => {
    const { reportPath, rulesPath, siteRoot } = await setup({
      ...validReport,
      grade: "A",
      findings: [{ ...validReport.findings[0], rule: "SEO-INVENTED" }],
    });

    const result = await run([reportPath, "--rules", rulesPath, "--root", siteRoot], {});

    expect(result).toEqual({
      code: 1,
      stdout: "",
      stderr: [
        `Reporte inválido: ${reportPath}`,
        "- TL-001: la regla SEO-INVENTED no existe en el catálogo.",
        "- La nota declarada es A, pero según los hallazgos es C.",
        "",
      ].join("\n"),
    });
  });

  test("takes the site root from SITE_INSPECTOR_ROOT when --root is absent, like the MCP server", async () => {
    const { reportPath, rulesPath, siteRoot } = await setup();

    const result = await run([reportPath, "--rules", rulesPath], { SITE_INSPECTOR_ROOT: siteRoot });

    expect(result.code).toBe(0);
  });

  test.each([
    [
      "no report path",
      (_r: string, rules: string, root: string) => ["--rules", rules, "--root", root],
      "Uso: validate-report <reporte.json> --rules <reglas.json> [--root <carpeta del sitio>]",
    ],
    [
      "two report paths",
      (r: string, rules: string, root: string) => [r, r, "--rules", rules, "--root", root],
      "Uso: validate-report <reporte.json> --rules <reglas.json> [--root <carpeta del sitio>]",
    ],
    [
      "an unknown option",
      (r: string, rules: string, root: string) => [r, "--rules", rules, "--root", root, "--fix"],
      "Uso: validate-report <reporte.json> --rules <reglas.json> [--root <carpeta del sitio>]",
    ],
    [
      "no --rules",
      (r: string, _rules: string, root: string) => [r, "--root", root],
      "Uso: validate-report <reporte.json> --rules <reglas.json> [--root <carpeta del sitio>]",
    ],
    ["no root at all", (r: string, rules: string) => [r, "--rules", rules], "Falta la carpeta del sitio: usa --root o SITE_INSPECTOR_ROOT."],
  ])("exits 2 with usage help when there is %s", async (_case, args, message) => {
    const { reportPath, rulesPath, siteRoot } = await setup();

    const result = await run(args(reportPath, rulesPath, siteRoot), {});

    expect(result).toEqual({ code: 2, stdout: "", stderr: `${message}\n` });
  });

  test("exits 2 when the report file does not exist", async () => {
    const { rulesPath, siteRoot } = await setup();
    const missing = join(await makeTempDir(), "missing.json");

    const result = await run([missing, "--rules", rulesPath, "--root", siteRoot], {});

    expect(result).toEqual({ code: 2, stdout: "", stderr: `No se pudo leer ${missing}.\n` });
  });

  test("exits 1 when the report is not valid JSON: the agent wrote it and must fix it", async () => {
    const { reportPath, rulesPath, siteRoot } = await setup("{ not json");

    const result = await run([reportPath, "--rules", rulesPath, "--root", siteRoot], {});

    expect(result).toEqual({
      code: 1,
      stdout: "",
      stderr: `Reporte inválido: ${reportPath}\n- El archivo no es JSON válido.\n`,
    });
  });

  test.each([
    ["not JSON", "{ nope"],
    ["not a list", { id: "SEO-SITEMAP", area: "seo" }],
    ["a rule without area", [{ id: "SEO-SITEMAP" }]],
    ["a rule with an unknown area", [{ id: "SEO-SITEMAP", area: "marketing" }]],
  ])("exits 2 when the rule catalog is %s: that is the harness's fault, not the report's", async (_case, content) => {
    const { reportPath, siteRoot } = await setup();
    const rulesPath = join(await makeTempDir(), "rules.json");
    await writeFile(rulesPath, typeof content === "string" ? content : JSON.stringify(content));

    const result = await run([reportPath, "--rules", rulesPath, "--root", siteRoot], {});

    expect(result).toEqual({ code: 2, stdout: "", stderr: `El catálogo de reglas ${rulesPath} no es válido.\n` });
  });
});
