import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { areas } from "./schema.ts";
import { validateReport, type RuleCatalog } from "./validate.ts";

/**
 * Exit codes, so a hook can tell who has to act:
 *   0  the report is valid;
 *   1  the report is invalid: the agent wrote it and must fix it;
 *   2  the harness is misconfigured (usage, missing file, bad rule catalog): a person must fix it.
 */
export interface RunResult {
  code: 0 | 1 | 2;
  stdout: string;
  stderr: string;
}

const usage = "Uso: validate-report <reporte.json> --rules <reglas.json> [--root <carpeta del sitio>]";

const ruleCatalogSchema = z.array(z.object({ id: z.string().min(1), area: z.enum(areas) }));

export async function run(args: string[], env: Record<string, string | undefined>): Promise<RunResult> {
  let parsed;
  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: { rules: { type: "string" }, root: { type: "string" } },
    });
  } catch {
    return misconfigured(usage);
  }
  const { positionals, values } = parsed;
  if (positionals.length !== 1 || values.rules === undefined) return misconfigured(usage);
  const reportPath = positionals[0] as string;
  const siteRoot = values.root ?? env["SITE_INSPECTOR_ROOT"];
  if (siteRoot === undefined) return misconfigured("Falta la carpeta del sitio: usa --root o SITE_INSPECTOR_ROOT.");

  const rules = parseJson(await readText(values.rules));
  const catalog = ruleCatalogSchema.safeParse(rules);
  if (!catalog.success) return misconfigured(`El catálogo de reglas ${values.rules} no es válido.`);

  const reportText = await readText(reportPath);
  if (reportText === undefined) return misconfigured(`No se pudo leer ${reportPath}.`);
  const report = parseJson(reportText);
  const errors =
    report === invalidJson
      ? ["El archivo no es JSON válido."]
      : await validateReport(report, { siteRoot, rules: catalog.data satisfies RuleCatalog });

  if (errors.length === 0) return { code: 0, stdout: `Reporte válido: ${reportPath}\n`, stderr: "" };
  return {
    code: 1,
    stdout: "",
    stderr: [`Reporte inválido: ${reportPath}`, ...errors.map((error) => `- ${error}`), ""].join("\n"),
  };
}

const invalidJson = Symbol("invalid JSON");

function parseJson(text: string | undefined): unknown {
  try {
    return JSON.parse(text as string);
  } catch {
    return invalidJson;
  }
}

async function readText(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return undefined;
  }
}

function misconfigured(message: string): RunResult {
  return { code: 2, stdout: "", stderr: `${message}\n` };
}
