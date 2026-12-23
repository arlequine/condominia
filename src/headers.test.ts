// What the browser is told it may load (acceso §6). Cloudflare adds public/_headers to the files of the web; the answers of
// the API carry their own (src/api/api.ts). That the browser obeys, and nothing breaks, is for the E2E: e2e/test.ts.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "vitest";

const ROOT = join(import.meta.dirname, "..");
const headers = readFileSync(join(ROOT, "public/_headers"), "utf8");
const policy = /^ {2}Content-Security-Policy: (.+)$/m.exec(headers)?.[1] ?? "";
const directives = new Map(policy.split("; ").map((directive) => [directive.split(" ")[0], directive.split(" ").slice(1)]));

describe("the headers of the web", () => {
  test("the scripts written in index.html are the only ones allowed, by their hash", () => {
    const html = readFileSync(join(ROOT, "index.html"), "utf8");
    // However the tag is written. The one of the application has nothing inside: it comes from here.
    const written = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((match) => match[1] ?? "").filter((script) => script !== "");
    const hashes = written.map((script) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`);
    assert.deepEqual(directives.get("script-src"), ["'self'", ...hashes]);
  });

  test("everything else comes only from here, or from nowhere", () => {
    const allowed = [...directives].filter(([name]) => name !== "script-src").flatMap(([, sources]) => sources);
    assert.deepEqual([...new Set(allowed)].sort(), ["'none'", "'self'"]);
    assert.deepEqual(directives.get("default-src"), ["'none'"]);
  });

  test("no other web can show it in a frame", () => {
    assert.deepEqual(directives.get("frame-ancestors"), ["'none'"]);
    assert.match(headers, /^ {2}X-Frame-Options: DENY$/m);
  });

  test("a file is only what it says it is", () => {
    assert.match(headers, /^ {2}X-Content-Type-Options: nosniff$/m);
  });
});
