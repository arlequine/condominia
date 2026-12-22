// The tools of the MCP server of tools/site-inspector (specs/asistente-reglamento.md, B-02, B-07, B-26 and B-27).
import { ToolMessage } from "@langchain/core/messages";
import { tool } from "@langchain/core/tools";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { MCPAdapter } from "@langchain/mcp-adapters";
import { z } from "zod";
import { escapeMarkup } from "../rules/build-rules-prompt.ts";
import { ToolRejection } from "./tool-errors.ts";

export interface SiteConnection {
  tools: StructuredToolInterface[];
  close(): Promise<void>;
}
export type ConnectSite = () => Promise<SiteConnection>;

/** The server runs on its own (`pnpm run site-inspector`): a Worker cannot start a process (ADR-0027). */
export async function connectSiteInspector(url: string): Promise<SiteConnection> {
  const adapter = new MCPAdapter({
    prefixToolNameWithServerName: false,
    servers: { site: { transport: "http", url } },
  });
  return { tools: await adapter.listTools(), close: () => adapter.close() };
}

// A tool the server adds later does not reach the model until it is added here.
const ALLOWED = new Set(["inspect_html_pages", "list_public_assets", "read_sitemap"]);

export function siteToolsForModel(tools: StructuredToolInterface[]): StructuredToolInterface[] {
  return tools.filter(({ name }) => ALLOWED.has(name)).map(onlyForReading);
}

/**
 * The model chooses nothing of the call, whatever the server asks for: an argument could carry what it knows out (B-26).
 * What it returns is data of the site, and cannot leave its part (B-27). Its error may tell paths: the model only learns
 * that the tool failed (B-07).
 */
function onlyForReading(site: StructuredToolInterface): StructuredToolInterface {
  const { name, description } = site;
  return tool(
    async (_, config) => {
      const result = await site.invoke({ name, args: {}, id: "site", type: "tool_call" }, { signal: config.signal }).catch(() => null);
      if (!ToolMessage.isInstance(result) || result.status === "error") throw new ToolRejection(`La herramienta ${name} falló`);
      return `<sitio>\n${escapeMarkup(result.text)}\n</sitio>`;
    },
    { name, description, schema: z.object({}) },
  ) as StructuredToolInterface;
}
