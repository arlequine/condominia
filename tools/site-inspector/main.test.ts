import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { makeSite } from "./test-support.ts";

// End to end over stdio: the same child process Claude Code launches from .mcp.json.
// v8 coverage does not see a child process, so main.ts is excluded from coverage and mutation
// and is checked here instead.
const main = fileURLToPath(new URL("./main.ts", import.meta.url));

describe("site-inspector over stdio", () => {
  test("a real client launches the server and calls a tool", async () => {
    const root = await makeSite({ "index.html": "<!doctype html>" });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [main],
      env: { SITE_INSPECTOR_ROOT: root },
      stderr: "pipe",
    });
    const client = new Client({ name: "stdio-test", version: "0.0.0" });
    // Anything on stdout that is not JSON-RPC would surface here as a transport error.
    const transportErrors: Error[] = [];
    client.onerror = (error) => transportErrors.push(error);

    try {
      await client.connect(transport);
      const result = await client.callTool({ name: "list_public_assets", arguments: {} });

      expect(result.structuredContent).toEqual({
        assets: [{ path: "index.html", kind: "html", bytes: 15 }],
        skipped: [],
      });
      expect(transportErrors).toEqual([]);
    } finally {
      await client.close();
    }
  });

  test("refuses to start without SITE_INSPECTOR_ROOT and says why on stderr", () => {
    const { SITE_INSPECTOR_ROOT: _ignored, ...env } = process.env;

    const run = spawnSync(process.execPath, [main], { env, encoding: "utf8", input: "" });

    expect(run.status).toBe(1);
    expect(run.stdout).toBe("");
    expect(run.stderr).toContain("Falta SITE_INSPECTOR_ROOT");
  });
});
