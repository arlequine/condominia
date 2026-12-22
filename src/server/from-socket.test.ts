import assert from "node:assert/strict";
import type { Socket } from "node:net";
import { test } from "vitest";
import { fromSocket } from "./from-socket.ts";

const from = (remoteAddress?: string) => ({ socket: { remoteAddress } as Socket });

test("the address is that of the connection, whatever the request says", async () => {
  const sent = new Request("http://localhost/v1/session", { method: "POST", body: "{}", headers: { "x-forwarded-for": "1.2.3.4", cookie: "a=1" } });
  const request = fromSocket(sent, from("203.0.113.9"));
  assert.equal(request.headers.get("x-forwarded-for"), "203.0.113.9");
  assert.equal(request.headers.get("cookie"), "a=1");
  assert.equal(request.method, "POST");
  assert.equal(await request.text(), "{}");
});

test("a connection already closed has no address", () => {
  assert.equal(fromSocket(new Request("http://localhost/", { headers: { "x-forwarded-for": "1.2.3.4" } }), from()).headers.get("x-forwarded-for"), "");
});
