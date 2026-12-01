import { z } from "zod";

// The report the Tech Lead skill (auditar-sitio) writes to docs/calidad/tech-lead/<site>.json.
// Structured on purpose: every rule a script can check stops depending on the model's judgment.

export const severities = ["blocker", "major", "minor"] as const;
export const areas = ["accessibility", "seo", "performance"] as const;
export const grades = ["A", "B", "C", "D"] as const;

/** Tools whose output can be cited as evidence: only facts the harness produced. */
export const evidenceTools = ["list_public_assets", "read_sitemap", "inspect_html_pages"] as const;

const nonEmpty = z.string().trim().min(1);

export const findingSchema = z.object({
  id: z.string().regex(/^TL-\d{3}$/),
  severity: z.enum(severities),
  area: z.enum(areas),
  rule: nonEmpty,
  evidence: z.object({
    tool: z.enum(evidenceTools),
    /** A path relative to the site root; it must be a file the site publishes. */
    path: nonEmpty.optional(),
    detail: nonEmpty,
  }),
  recommendation: nonEmpty,
});

export const reportSchema = z.object({
  site: nonEmpty,
  /** False when the site could not be inspected at all (e.g. the root did not exist). */
  inspected: z.boolean(),
  /** What the audit could not cover (e.g. content rendered by JavaScript). Required, possibly empty. */
  limitations: z.array(nonEmpty),
  findings: z.array(findingSchema),
  grade: z.enum(grades),
});

export type Severity = (typeof severities)[number];
export type Grade = (typeof grades)[number];
export type Finding = z.infer<typeof findingSchema>;
export type Report = z.infer<typeof reportSchema>;
