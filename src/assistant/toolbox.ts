// The tools the model receives, according to who asks (specs/asistente-reglamento.md, B-02, B-07 and B-18).
import type { StructuredToolInterface } from "@langchain/core/tools";
import type { Role } from "../catalog/types.ts";
import { SITE_TIMEOUT_MS } from "./limits.ts";
import { searchRulesTool } from "./search-rules-tool.ts";
import type { SearchRules } from "./search-rules-tool.ts";
import { siteToolsForModel } from "./site-inspector.ts";
import type { ConnectSite, SiteConnection } from "./site-inspector.ts";
import type { SiteAccess } from "./types.ts";
import { withdrawArticleTool } from "./withdraw-article-tool.ts";
import type { WithdrawDeps } from "./withdraw-article-tool.ts";

export interface Toolbox {
  tools: StructuredToolInterface[];
  site: SiteAccess;
  close(): Promise<void>;
}

export async function openToolbox(
  role: Role,
  deps: { search: SearchRules; connectSite: ConnectSite; withdraw: WithdrawDeps },
  siteTimeoutMs = SITE_TIMEOUT_MS,
): Promise<Toolbox> {
  if (role !== "admin") return { tools: [searchRulesTool(deps.search)], site: "none", close: async () => {} };
  // Withdrawing only pauses for its approval: it works with or without the site (B-18).
  const own = [searchRulesTool(deps.search, { withIds: true }), withdrawArticleTool(deps.withdraw)];
  const site = await connectInTime(deps.connectSite, siteTimeoutMs);
  // Without the site, the rules can still be asked about.
  if (site === null) return { tools: own, site: "unavailable", close: async () => {} };
  const siteTools = siteToolsForModel(site.tools);
  return { tools: [...own, ...siteTools], site: siteTools.length > 0 ? "available" : "unavailable", close: () => site.close() };
}

async function connectInTime(connectSite: ConnectSite, timeoutMs: number): Promise<SiteConnection | null> {
  const connecting = connectSite().catch((error: unknown) => {
    console.error("No se pudo conectar con site-inspector:", error);
    return null;
  });
  const { promise: late, resolve } = Promise.withResolvers<"late">();
  const timer = setTimeout(resolve, timeoutMs, "late");
  const site = await Promise.race([connecting, late]);
  clearTimeout(timer);
  if (site !== "late") return site;
  // If it ever starts, nobody will use it.
  void connecting.then((unused) => unused?.close());
  return null;
}
