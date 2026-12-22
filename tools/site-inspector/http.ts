// The same server over HTTP, for whoever cannot start a process, like the assistant in a Worker (ADR-0027).
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createSiteInspectorServer } from "./server.ts";

export interface HttpSiteInspector {
  url: string;
  close(): Promise<void>;
}

/** Only for this machine: it has no password. `port` 0 takes any that is free. */
export async function serveSiteInspector({ root, port }: { root: string; port: number }): Promise<HttpSiteInspector> {
  const server: Server = createServer(async (request, response) => {
    const { port: own } = server.address() as AddressInfo;
    // A page open in the browser could reach this machine with a name of its own (DNS rebinding).
    if (request.headers.host !== `127.0.0.1:${own}` || request.headers.origin !== undefined) return void response.writeHead(403).end();
    if (request.url !== "/mcp") return void response.writeHead(404).end();
    // Nothing is kept between requests, so there is nothing to listen to or to end.
    if (request.method !== "POST") return void response.writeHead(405, { Allow: "POST" }).end();
    const transport = new StreamableHTTPServerTransport({ enableJsonResponse: true });
    const mcp = createSiteInspectorServer({ root });
    response.on("close", () => void mcp.close());
    await mcp.connect(transport as Parameters<typeof mcp.connect>[0]);
    await transport.handleRequest(request, response);
  });
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  server.once("error", reject).listen(port, "127.0.0.1", resolve);
  await promise;
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`,
    close: () =>
      new Promise((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
