import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse, type DefaultTreeAdapterTypes } from "parse5";
import { listAssets } from "./assets.ts";

type Node = DefaultTreeAdapterTypes.Node;
type Element = DefaultTreeAdapterTypes.Element;

/**
 * Facts about one HTML page, computed here so the model judges facts instead of reading HTML.
 * The only free text is `untrusted.title`: site content, sanitized and truncated, never instructions.
 */
export interface PageFacts {
  path: string;
  lang: string | null;
  hasTitle: boolean;
  titleLength: number;
  titleIsTemplateDefault: boolean;
  hasMetaDescription: boolean;
  hasCanonical: boolean;
  hasViewport: boolean;
  viewportBlocksZoom: boolean;
  h1Count: number;
  headingLevels: number[];
  imagesWithoutAlt: string[];
  decorativeImages: number;
  linksWithoutText: number;
  renderBlocking: string[];
  bodyTextLength: number;
  bodyIsShell: boolean;
  untrusted: { title: string | null };
}

/** Below this much visible text the body is a shell whose content only exists after running JS. */
const shellTextThreshold = 50;
const untrustedMaxLength = 120;
const templateTitles = new Set(["react router", "vite app", "vite + react", "vite + react + ts", "react app", "document", "untitled"]);
// <template> needs no entry: parse5 keeps its content in `content`, outside `childNodes`.
const invisibleTags = new Set(["script", "style", "noscript"]);

/** Inspects every .html file the site publishes (symlinks excluded, as in list_public_assets). */
export async function inspectHtmlPages(root: string): Promise<{ pages: PageFacts[] }> {
  const { assets } = await listAssets(root);
  const pages: PageFacts[] = [];
  for (const asset of assets.filter((candidate) => candidate.kind === "html")) {
    pages.push(pageFacts(asset.path, await readFile(join(root, asset.path), "utf8")));
  }
  return { pages };
}

function pageFacts(path: string, html: string): PageFacts {
  const elements = [...descendants(parse(html))];
  const byTag = (tag: string) => elements.filter((element) => element.tagName === tag);
  const head = byTag("head")[0] as Element;
  const body = byTag("body")[0] as Element;

  const titleElement = byTag("title")[0];
  const rawTitle = titleElement === undefined ? "" : textOf(titleElement).trim();
  const title = collapse(rawTitle);
  const viewport = findMeta(elements, "viewport");
  const description = attr(findMeta(elements, "description"), "content")?.trim();
  const headings = elements.flatMap((element) => (/^h[1-6]$/.test(element.tagName) ? [Number(element.tagName[1])] : []));
  const images = byTag("img");
  const bodyTextLength = collapse(textOf(body)).length;

  return {
    path,
    lang: attr(byTag("html")[0] as Element, "lang") ?? null,
    hasTitle: title !== "",
    titleLength: rawTitle.length,
    titleIsTemplateDefault: templateTitles.has(title.toLowerCase()),
    hasMetaDescription: description !== undefined && description !== "",
    hasCanonical: byTag("link").some((link) => relTokens(link).includes("canonical")),
    hasViewport: viewport !== undefined,
    viewportBlocksZoom: blocksZoom(attr(viewport, "content") ?? ""),
    h1Count: headings.filter((level) => level === 1).length,
    headingLevels: headings,
    imagesWithoutAlt: images.filter((image) => attr(image, "alt") === undefined).map((image) => attr(image, "src") ?? "(sin src)"),
    decorativeImages: images.filter((image) => attr(image, "alt")?.trim() === "").length,
    linksWithoutText: byTag("a").filter((link) => !hasAccessibleName(link)).length,
    renderBlocking: [...descendants(head)].flatMap(renderBlockingResource),
    bodyTextLength,
    bodyIsShell: bodyTextLength < shellTextThreshold,
    untrusted: { title: title === "" ? null : sanitize(title) },
  };
}

function* descendants(node: Node): Generator<Element> {
  for (const child of "childNodes" in node ? node.childNodes : []) {
    if ("tagName" in child) yield child;
    yield* descendants(child);
  }
}

function textOf(node: Node): string {
  if (node.nodeName === "#text") return (node as DefaultTreeAdapterTypes.TextNode).value;
  if ("tagName" in node && invisibleTags.has(node.tagName)) return "";
  return "childNodes" in node ? node.childNodes.map(textOf).join("") : "";
}

function attr(element: Element | undefined, name: string): string | undefined {
  return element?.attrs.find((attribute) => attribute.name === name)?.value;
}

function relTokens(element: Element): string[] {
  return attr(element, "rel")?.toLowerCase().split(/\s/) ?? [];
}

function findMeta(elements: Element[], name: string): Element | undefined {
  return elements.find((element) => element.tagName === "meta" && attr(element, "name")?.toLowerCase() === name);
}

/** WCAG 1.4.4: the page must allow zooming to at least 200 %. */
function blocksZoom(viewport: string): boolean {
  const settings = new Map(
    viewport.split(",").map((pair) => pair.split("=").map((part) => part.trim().toLowerCase()) as [string, string]),
  );
  const userScalable = settings.get("user-scalable");
  const maximumScale = Number(settings.get("maximum-scale") ?? Number.POSITIVE_INFINITY);
  return userScalable === "no" || userScalable === "0" || maximumScale < 2;
}

function hasAccessibleName(link: Element): boolean {
  if (collapse(textOf(link)) !== "") return true;
  if (["aria-label", "aria-labelledby", "title"].some((name) => (attr(link, name) ?? "").trim() !== "")) return true;
  return [...descendants(link)].some((child) => child.tagName === "img" && (attr(child, "alt") ?? "").trim() !== "");
}

/** Stylesheets and classic scripts in <head> that stop the first render until they download. */
function renderBlockingResource(element: Element): string[] {
  const href = attr(element, "href");
  if (element.tagName === "link" && relTokens(element).includes("stylesheet") && attr(element, "media") !== "print") {
    return href === undefined ? [] : [href];
  }
  const src = attr(element, "src");
  const deferred = ["async", "defer"].some((name) => attr(element, name) !== undefined) || attr(element, "type") === "module";
  return element.tagName === "script" && src !== undefined && !deferred ? [src] : [];
}

function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Control and format characters (newlines, bidi overrides, zero-width) become spaces; then truncate. */
function sanitize(text: string): string {
  const clean = collapse(text.replace(/[\p{Cc}\p{Cf}]/gu, " "));
  return clean.length > untrustedMaxLength ? `${clean.slice(0, untrustedMaxLength)}…` : clean;
}
