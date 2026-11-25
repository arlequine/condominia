import { z } from "zod";
import { isReadableDirectory, listAssets } from "../site-inspector/assets.ts";
import { reportSchema, type Finding, type Grade, type Report, type Severity } from "./schema.ts";

/** The rules the skill may cite. Each finding must use one of them, in its own area. */
export type RuleCatalog = ReadonlyArray<{ id: string; area: string }>;

export interface ValidationContext {
  /** The built site the report talks about: evidence paths must exist in it. */
  siteRoot: string;
  rules: RuleCatalog;
}

const rank: Record<Severity, number> = { blocker: 0, major: 1, minor: 2 };

/** The grade follows from the findings; the model never chooses it. */
export function gradeFor(findings: ReadonlyArray<Pick<Finding, "severity">>, inspected: boolean): Grade {
  const blockers = findings.filter((finding) => finding.severity === "blocker").length;
  if (!inspected || blockers >= 3) return "D";
  if (blockers > 0) return "C";
  if (findings.some((finding) => finding.severity === "major")) return "B";
  return "A";
}

/**
 * Checks a Tech Lead report against everything a script can verify. Returns every problem
 * at once (in Spanish: the agent and the student read them); an empty list means valid.
 */
export async function validateReport(candidate: unknown, context: ValidationContext): Promise<string[]> {
  if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) {
    return ["Esquema: el reporte debe ser un objeto JSON."];
  }
  const parsed = reportSchema.safeParse(candidate, { error: spanishErrors });
  if (!parsed.success) return parsed.error.issues.map(schemaError);

  if (!(await isReadableDirectory(context.siteRoot))) {
    return [`No se pudo leer la raíz del sitio: ${context.siteRoot}`];
  }
  const published = new Set((await listAssets(context.siteRoot)).assets.map((asset) => asset.path));

  const report = parsed.data;
  return [
    ...orderErrors(report.findings),
    ...duplicateErrors(report.findings),
    ...report.findings.flatMap((finding) => findingErrors(finding, context.rules, published)),
    ...gradeErrors(report),
  ];
}

const spanishLocale = z.locales.es().localeError;

function spanishErrors(issue: Parameters<typeof spanishLocale>[0]): string {
  return issue.input === undefined ? "es obligatorio" : `no es válido (${String(spanishLocale(issue))})`;
}

function schemaError(issue: z.core.$ZodIssue): string {
  const path = issue.path
    .map((segment) => (typeof segment === "number" ? `[${segment}]` : `.${String(segment)}`))
    .join("")
    .slice(1); // The report's root is an object, so the path starts with ".<key>".
  return `Esquema: ${path} ${issue.message}.`;
}

function orderErrors(findings: readonly Finding[]): string[] {
  return findings.slice(1).flatMap((finding, index) => {
    const previous = findings[index] as Finding;
    return rank[finding.severity] < rank[previous.severity]
      ? [
          `Los hallazgos deben ir de bloqueante a menor: ${finding.id} (${finding.severity}) va después de ${previous.id} (${previous.severity}).`,
        ]
      : [];
  });
}

function duplicateErrors(findings: readonly Finding[]): string[] {
  const ids = findings.map((finding) => finding.id);
  const repeated = new Set(ids.filter((id, index) => ids.indexOf(id) !== index));
  return [...repeated].map((id) => `El id ${id} está repetido.`);
}

function findingErrors(finding: Finding, rules: RuleCatalog, published: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  const rule = rules.find((candidate) => candidate.id === finding.rule);
  if (rule === undefined) {
    errors.push(`${finding.id}: la regla ${finding.rule} no existe en el catálogo.`);
  } else if (rule.area !== finding.area) {
    errors.push(`${finding.id}: la regla ${rule.id} es del área ${rule.area}, no ${finding.area}.`);
  }
  const { path } = finding.evidence;
  if (path !== undefined && !published.has(path)) {
    errors.push(`${finding.id}: la evidencia cita ${path}, que el sitio no publica.`);
  }
  return errors;
}

function gradeErrors(report: Report): string[] {
  const expected = gradeFor(report.findings, report.inspected);
  return report.grade === expected
    ? []
    : [`La nota declarada es ${report.grade}, pero según los hallazgos es ${expected}.`];
}
