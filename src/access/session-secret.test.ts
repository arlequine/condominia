import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "vitest";
import { PUBLIC_SECRET, sessionSecret } from "./session-secret.ts";

const OWN_SECRET = "a-secret-that-nobody-has-published-0123456789";

describe("the secret of the sessions (acceso §6)", () => {
  test.each(["http://localhost:5173", "http://127.0.0.1:5173", "http://[::1]:5173"])("the public one works on this machine: %s", (baseUrl) => {
    assert.equal(sessionSecret(PUBLIC_SECRET, baseUrl), PUBLIC_SECRET);
  });

  test.each(["https://condominia.example", "https://localhost.condominia.example", "http://192.168.1.20:5173"])(
    "the public one is refused anywhere else: %s",
    (baseUrl) => {
      assert.throws(() => sessionSecret(PUBLIC_SECRET, baseUrl), /BETTER_AUTH_SECRET.*openssl rand -base64 32/);
    },
  );

  test("one of our own works anywhere", () => {
    assert.equal(sessionSecret(OWN_SECRET, "https://condominia.example"), OWN_SECRET);
  });

  test.each([".dev.vars.example", ".dev.vars.e2e"])("it is the one published in %s", (file) => {
    const published = /^BETTER_AUTH_SECRET=(.+)$/m.exec(readFileSync(join(import.meta.dirname, "../..", file), "utf8"));
    assert.equal(published?.[1], PUBLIC_SECRET);
  });
});
