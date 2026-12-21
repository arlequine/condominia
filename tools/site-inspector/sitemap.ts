import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { XMLParser, XMLValidator } from "fast-xml-parser";

export interface RobotsReport {
  found: boolean;
  sitemapDirectives: string[];
  errors: string[];
}

export interface SitemapReport {
  found: boolean;
  valid: boolean;
  urls: string[];
  errors: string[];
}

export interface SitemapSummary {
  robots: RobotsReport;
  sitemap: SitemapReport;
}

type FileRead = { status: "missing" } | { status: "symlink" } | { status: "ok"; text: string };

/** Reads robots.txt and sitemap.xml at the site root. Missing or invalid files are findings, not failures. */
export async function readSitemapSummary(root: string): Promise<SitemapSummary> {
  const [robots, sitemap] = await Promise.all([readAtRoot(root, "robots.txt"), readAtRoot(root, "sitemap.xml")]);
  return { robots: summarizeRobots(robots), sitemap: summarizeSitemap(sitemap) };
}

/** A symlink could point outside the root, so it is reported and never followed. */
async function readAtRoot(root: string, name: string): Promise<FileRead> {
  const path = join(root, name);
  try {
    if ((await lstat(path)).isSymbolicLink()) return { status: "symlink" };
  } catch {
    return { status: "missing" };
  }
  return { status: "ok", text: await readFile(path, "utf8") };
}

function summarizeRobots(file: FileRead): RobotsReport {
  if (file.status === "missing") return { found: false, sitemapDirectives: [], errors: [] };
  if (file.status === "symlink") {
    return { found: true, sitemapDirectives: [], errors: [symlinkError("robots.txt")] };
  }
  const sitemapDirectives = file.text
    .split(/\r?\n/)
    .map((line) => /^\s*sitemap\s*:\s*(\S+)/i.exec(line)?.[1])
    .filter((url): url is string => url !== undefined);
  return { found: true, sitemapDirectives, errors: [] };
}

// Defaults that matter here: attributes are ignored and text values are trimmed.
const parser = new XMLParser({
  removeNSPrefix: true,
  isArray: (name) => name === "url" || name === "sitemap",
});

function summarizeSitemap(file: FileRead): SitemapReport {
  if (file.status === "missing") return { found: false, valid: false, urls: [], errors: [] };
  if (file.status === "symlink") return invalid(symlinkError("sitemap.xml"));

  const validation = XMLValidator.validate(file.text);
  if (validation !== true) {
    return invalid(`XML mal formado (línea ${validation.err.line}): ${validation.err.msg}`);
  }

  const document = parser.parse(file.text) as Record<string, unknown>;
  const entries = sitemapEntries(document);
  if (entries === undefined) return invalid("El elemento raíz debe ser <urlset> o <sitemapindex>.");

  const urls: string[] = [];
  for (const entry of entries) {
    // A text-only entry parses as a string, whose `loc` is undefined.
    const loc = (entry as { loc?: unknown }).loc;
    if (typeof loc !== "string" || loc === "") return invalid("Una entrada <url> no tiene <loc>.");
    urls.push(loc);
  }
  if (urls.length === 0) return invalid("El sitemap no contiene ninguna URL.");
  return { found: true, valid: true, urls, errors: [] };
}

/** The <url> entries of a urlset or the <sitemap> entries of a sitemap index; undefined for any other root. */
function sitemapEntries(document: Record<string, unknown>): unknown[] | undefined {
  // The validator already guarantees a single root element.
  const rootName = Object.keys(document)
    .filter((name) => name !== "?xml")
    .join();
  const childName = new Map([
    ["urlset", "url"],
    ["sitemapindex", "sitemap"],
  ]).get(rootName);
  if (childName === undefined) return undefined;
  // An empty root parses as "", whose child is undefined like a root without children.
  const rootElement = document[rootName] as Record<string, unknown>;
  return (rootElement[childName] as unknown[] | undefined) ?? [];
}

function invalid(error: string): SitemapReport {
  return { found: true, valid: false, urls: [], errors: [error] };
}

function symlinkError(name: string): string {
  return `${name} es un enlace simbólico y no se sigue.`;
}
