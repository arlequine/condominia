// Entry point Claude Code launches over stdio (see .mcp.json).
// stdout is the protocol channel: every log goes to stderr.
import { resolve } from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createSiteInspectorServer } from "./server.ts";

const root = process.env["SITE_INSPECTOR_ROOT"];
if (root === undefined || root === "") {
  console.error("Falta SITE_INSPECTOR_ROOT: la carpeta del sitio construido que el servidor puede leer.");
  process.exit(1);
}

await createSiteInspectorServer({ root: resolve(root) }).connect(new StdioServerTransport());
console.error(`site-inspector escuchando por stdio; raíz: ${resolve(root)}`);
