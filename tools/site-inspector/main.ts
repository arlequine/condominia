// Entry point. Claude Code launches it over stdio (see .mcp.json); with `--http <port>`, it serves the assistant.
// Over stdio, stdout is the protocol channel: every log goes to stderr.
import { resolve } from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { serveSiteInspector } from "./http.ts";
import { createSiteInspectorServer } from "./server.ts";

const root = process.env["SITE_INSPECTOR_ROOT"];
if (root === undefined || root === "") {
  console.error("Falta SITE_INSPECTOR_ROOT: la carpeta del sitio construido que el servidor puede leer.");
  process.exit(1);
}

const [mode, port] = process.argv.slice(2);
if (mode === "--http") {
  const { url } = await serveSiteInspector({ root: resolve(root), port: Number(port) });
  console.error(`site-inspector escuchando en ${url}; raíz: ${resolve(root)}`);
} else {
  await createSiteInspectorServer({ root: resolve(root) }).connect(new StdioServerTransport());
  console.error(`site-inspector escuchando por stdio; raíz: ${resolve(root)}`);
}
