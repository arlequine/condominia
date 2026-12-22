// The web and its API in one Node process, until both are a Cloudflare Worker (ADR-0031).
import { serve } from "@hono/node-server";
import type { HttpBindings } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { api } from "./api.ts";
import { fromSocket } from "./from-socket.ts";

const ROOT = "dist";
const PORT = Number(process.env["PORT"] ?? 3000);

const files = new Hono()
  // Their names change with what they contain; index.html is the one that says which ones are current.
  .use("/assets/*", serveStatic({ root: ROOT, onFound: (_, c) => c.header("Cache-Control", "public, max-age=31536000, immutable") }))
  .use(serveStatic({ root: ROOT, onFound: (_, c) => c.header("Cache-Control", "no-cache") }))
  .get("/assets/*", (c) => c.notFound())
  // Any other address is a screen, and the browser decides which.
  .get("*", serveStatic({ path: `${ROOT}/index.html`, onFound: (_, c) => c.header("Cache-Control", "no-cache") }));

serve(
  {
    port: PORT,
    fetch: (request, env) =>
      new URL(request.url).pathname.startsWith("/v1/") ? api.fetch(fromSocket(request, (env as HttpBindings).incoming)) : files.fetch(request, env),
  },
  () => console.log(`CondominIA en http://localhost:${PORT}`),
);
