import { request } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import { beforeEach, describe, expect, onTestFinished, test } from "vitest";
import { serveSiteInspector } from "./http.ts";
import type { HttpSiteInspector } from "./http.ts";
import { makeSite } from "./test-support.ts";

let server: HttpSiteInspector;
beforeEach(async () => {
  server = await serveSiteInspector({ root: await makeSite({ "index.html": "<!doctype html>" }), port: 0 });
  return () => server.close();
});

/** With node:http, because fetch does not let anyone choose the Host. */
function statusOf(path: string, method: string, headers: Record<string, string> = {}): Promise<number | undefined> {
  const { promise, resolve, reject } = Promise.withResolvers<number | undefined>();
  request(new URL(path, server.url), { method, headers }, (response) => {
    response.resume();
    resolve(response.statusCode);
  })
    .on("error", reject)
    .end();
  return promise;
}

describe("site-inspector over HTTP", () => {
  test("it gives the same tools as over stdio, to several at once", async () => {
    const ask = async () => {
      const client = new Client({ name: "test", version: "1" });
      onTestFinished(() => client.close());
      await client.connect(new StreamableHTTPClientTransport(new URL(server.url)) as Transport);
      expect((await client.listTools()).tools.map(({ name }) => name).sort()).toEqual(["inspect_html_pages", "list_public_assets", "read_sitemap"]);
      return (await client.callTool({ name: "list_public_assets" })).structuredContent;
    };
    const found = { assets: [{ path: "index.html", kind: "html", bytes: 15 }], skipped: [] };
    expect(await Promise.all([ask(), ask()])).toEqual([found, found]);
  });

  test("only programs of this machine reach it: not a page, whatever name it uses", async () => {
    expect(await statusOf("/mcp", "POST", { host: "evil.example" })).toBe(403);
    expect(await statusOf("/mcp", "POST", { origin: "http://evil.example" })).toBe(403);
    expect(new URL(server.url).hostname).toBe("127.0.0.1");
  });

  test("there is nothing else to ask it", async () => {
    expect(await statusOf("/mcp", "GET")).toBe(405);
    expect(await statusOf("/other", "POST")).toBe(404);
  });

  test("a port in use is said, not ignored", async () => {
    await expect(serveSiteInspector({ root: ".", port: Number(new URL(server.url).port) })).rejects.toThrow(/EADDRINUSE/);
  });
});
