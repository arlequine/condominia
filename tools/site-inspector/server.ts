import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { isReadableDirectory, listAssets } from "./assets.ts";
import { readSitemapSummary } from "./sitemap.ts";

export interface SiteInspectorOptions {
  /** Directory with the built site (e.g. arlequin-dev/dist). Tools never read outside it. */
  root: string;
}

// Hints for the client, not guarantees: the real boundary is `root`, enforced in code.
const readOnlyLocal = { readOnlyHint: true, openWorldHint: false } as const;

const assetInventoryShape = {
  assets: z.array(
    z.object({
      path: z.string(),
      kind: z.enum(["html", "css", "js", "image", "font", "json", "xml", "text", "other"]),
      bytes: z.number().int().nonnegative(),
    }),
  ),
  skipped: z.array(z.object({ path: z.string(), reason: z.literal("symlink") })),
};

const sitemapReportShape = {
  robots: z.object({ found: z.boolean(), sitemapDirectives: z.array(z.string()), errors: z.array(z.string()) }),
  sitemap: z.object({
    found: z.boolean(),
    valid: z.boolean(),
    urls: z.array(z.string()),
    errors: z.array(z.string()),
  }),
};

export function createSiteInspectorServer({ root }: SiteInspectorOptions): McpServer {
  const server = new McpServer({ name: "site-inspector", version: "0.1.0" });

  server.registerTool(
    "list_public_assets",
    {
      title: "List public assets",
      description:
        "Lists every file the built site publishes (path relative to the site root, kind and size in bytes). Symlinks are reported in `skipped` and never followed. Read-only; never leaves the configured root.",
      inputSchema: {},
      outputSchema: assetInventoryShape,
      annotations: readOnlyLocal,
    },
    async () => {
      if (!(await isReadableDirectory(root))) return rootError(root);
      return structured(await listAssets(root));
    },
  );

  server.registerTool(
    "read_sitemap",
    {
      title: "Read sitemap",
      description:
        "Reads robots.txt and sitemap.xml from the built site and returns a structured summary (whether each exists, declared sitemaps, URLs and parse errors). A missing file is a normal result, not an error.",
      inputSchema: {},
      outputSchema: sitemapReportShape,
      annotations: readOnlyLocal,
    },
    async () => {
      if (!(await isReadableDirectory(root))) return rootError(root);
      return structured(await readSitemapSummary(root));
    },
  );

  return server;
}

/** Success: the same data as structured content (for code) and as JSON text (for the model). */
function structured(data: object): CallToolResult {
  return {
    structuredContent: { ...data },
    content: [{ type: "text", text: JSON.stringify(data) }],
  };
}

/** The tool could not do its job: a misconfigured server, not a finding about the site. */
function rootError(root: string): CallToolResult {
  return {
    isError: true,
    content: [{ type: "text", text: `La raíz del sitio no es una carpeta legible: ${root}` }],
  };
}
