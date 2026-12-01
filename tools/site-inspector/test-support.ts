import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult, TextContent } from "@modelcontextprotocol/sdk/types.js";
import { createSiteInspectorServer } from "./server.ts";

// Test support shared by the site-inspector suites. Everything is torn down after each test.
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

/** Real Client ↔ server over the protocol (initialize → tools/list → tools/call), no child process. */
export async function connect(root: string): Promise<Client> {
  const server = createSiteInspectorServer({ root });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  cleanups.push(() => client.close());
  return client;
}

/** Creates a temporary built site with the given files (relative path → content). */
export async function makeSite(files: Record<string, string>): Promise<string> {
  const root = await makeTempDir();
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  return root;
}

export async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "site-inspector-"));
  cleanups.push(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

export async function callTool(root: string, name: string): Promise<CallToolResult> {
  const client = await connect(root);
  return (await client.callTool({ name, arguments: {} })) as CallToolResult;
}

/** The text the model reads: the first content block. */
export function textOf(result: CallToolResult): string {
  const [block] = result.content;
  expect(block?.type).toBe("text");
  return (block as TextContent).text;
}
