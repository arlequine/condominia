// The tools of the MCP server of tools/site-inspector (specs/asistente-reglamento.md, B-02 and B-07).
import { ToolMessage } from "@langchain/core/messages";
import { tool } from "@langchain/core/tools";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { MCPAdapter } from "@langchain/mcp-adapters";
import { ToolRejection } from "./tool-errors.ts";

export interface SiteConnection {
  tools: StructuredToolInterface[];
  close(): Promise<void>;
}
export type ConnectSite = () => Promise<SiteConnection>;

// Relative to where the application starts: a bundled file does not know where it came from.
const SERVER = "tools/site-inspector/main.ts";

/** Starts the server as a process that can only read `root`. */
export async function connectSiteInspector(root: string): Promise<SiteConnection> {
  const adapter = new MCPAdapter({
    prefixToolNameWithServerName: false,
    servers: { site: { transport: "stdio", command: process.execPath, args: [SERVER], env: { SITE_INSPECTOR_ROOT: root }, stderr: "ignore" } },
  });
  return { tools: await adapter.listTools(), close: () => adapter.close() };
}

// A tool the server adds later does not reach the model until it is added here.
const ALLOWED = new Set(["inspect_html_pages", "list_public_assets", "read_sitemap"]);

export function siteToolsForModel(tools: StructuredToolInterface[]): StructuredToolInterface[] {
  return tools.filter(({ name }) => ALLOWED.has(name)).map(withoutDetails);
}

/** The error of the server may tell paths: the model only learns that the tool failed. */
function withoutDetails(site: StructuredToolInterface): StructuredToolInterface {
  const { name, description, schema } = site;
  return tool(
    async (args: Record<string, unknown>, config) => {
      const result = await site.invoke({ name, args, id: "site", type: "tool_call" }, { signal: config.signal }).catch(() => null);
      if (!ToolMessage.isInstance(result) || result.status === "error") throw new ToolRejection(`La herramienta ${name} falló`);
      return result.text;
    },
    { name, description, schema },
  ) as StructuredToolInterface;
}
