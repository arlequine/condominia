// Against the seed (database/seed.sql), with the connection of the server: the one that has almost no permissions.
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { inspect } from "node:util";
import type { Pool } from "pg";
import { afterAll, onTestFinished, test, vi } from "vitest";
import { localPool, serverPool } from "../../postgres/test-support.ts";
import { MAX_LOGINS, postgresSessions } from "./sessions.ts";

const admin = localPool();
const server = serverPool();
afterAll(() => Promise.all([admin.end(), server.end()]));

const OPTIONS = { secret: "only-for-the-tests-of-sessions-0123456789", baseUrl: "http://localhost:3000", secureCookies: false };
const sessions = postgresSessions(server, OPTIONS);
const ANA = { email: "ana@valle-real.example", password: "condominia" };

/** A device of its own: its attempts are not counted with those of other tests, and nothing of it is left. */
function device(): Headers {
  const ip = `203.0.113.${randomInt(1, 255)}`;
  onTestFinished(async () => {
    await admin.query("delete from auth.sessions where ip_address = $1", [ip]);
    await admin.query("delete from auth.rate_limits where key like $1 || '%'", [ip]);
  });
  return new Headers({ "cf-connecting-ip": ip, "user-agent": "test" });
}

/** The browser sends back what it was given. */
const withCookies = (setCookie: string[]) => new Headers({ cookie: setCookie.map((cookie) => cookie.split(";")[0]).join("; ") });

async function idOf(email: string): Promise<string> {
  const { rows } = await admin.query("select id from auth.users where email = $1", [email]);
  return rows[0].id;
}

test("the right password opens a session of that person, in a cookie that code in the browser cannot read", async () => {
  const { outcome, setCookie } = await sessions.logIn(ANA, device());
  assert.equal(outcome, "accepted");
  assert.ok(setCookie.length > 0);
  for (const cookie of setCookie) assert.match(cookie, /; HttpOnly; SameSite=Lax/);
  assert.equal((await sessions.find(withCookies(setCookie))).userId, await idOf(ANA.email));
});

test("in production the cookie only travels over HTTPS", async () => {
  const { setCookie } = await postgresSessions(server, { ...OPTIONS, secureCookies: true }).logIn(ANA, device());
  assert.ok(setCookie.length > 0);
  for (const cookie of setCookie) assert.match(cookie, /; Secure/);
});

test("a wrong password, an unknown email and something that is not an email are the same rejection (L-02)", async () => {
  const from = device();
  for (const login of [
    { ...ANA, password: "x" },
    { ...ANA, email: "nadie@valle-real.example" },
    { ...ANA, email: "ana" },
  ]) {
    assert.deepEqual(await sessions.logIn(login, from), { outcome: "rejected", setCookie: [] });
  }
});

test("without a cookie, or with one that was tampered with, there is no session", async () => {
  assert.deepEqual(await sessions.find(new Headers()), { userId: null, setCookie: [] });
  const { setCookie } = await sessions.logIn(ANA, device());
  const cookies = withCookies(setCookie).get("cookie")!;
  const forged = cookies.replace(/=(.)/, (_, first: string) => `=${first === "a" ? "b" : "a"}`);
  assert.equal((await sessions.find(new Headers({ cookie: forged }))).userId, null);
});

test("logging out ends the session in the database: a copy of the cookie is worth nothing (L-06)", async () => {
  const from = device();
  const phone = withCookies((await sessions.logIn(ANA, from)).setCookie);
  const laptop = withCookies((await sessions.logIn(ANA, from)).setCookie);
  const { setCookie } = await sessions.logOut(phone);
  assert.ok(setCookie.every((cookie) => cookie.includes("Max-Age=0")) && setCookie.length > 0);
  assert.equal((await sessions.find(phone)).userId, null);
  assert.equal((await sessions.find(laptop)).userId, await idOf(ANA.email), "only this device");
});

test("a session in use is renewed, and an expired one is over", async () => {
  const browser = withCookies((await sessions.logIn(ANA, device())).setCookie);
  assert.deepEqual((await sessions.find(browser)).setCookie, [], "just opened: nothing to renew");

  const user = await idOf(ANA.email);
  await admin.query("update auth.sessions set expires_at = now() + interval '3 days' where user_id = $1", [user]);
  const renewed = await sessions.find(browser);
  assert.equal(renewed.userId, user);
  assert.ok(renewed.setCookie.length > 0);

  await admin.query("update auth.sessions set expires_at = now() - interval '1 second' where user_id = $1", [user]);
  assert.equal((await sessions.find(browser)).userId, null);
});

test(`after ${MAX_LOGINS} attempts from one address, not even the right password gets in`, async () => {
  const from = device();
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => errors.mockRestore());
  for (let attempt = 0; attempt < MAX_LOGINS; attempt++) assert.equal((await sessions.logIn({ ...ANA, password: "x" }, from)).outcome, "rejected");
  assert.deepEqual(await sessions.logIn(ANA, from), { outcome: "unavailable", setCookie: [] });
  assert.equal((await sessions.logIn(ANA, device())).outcome, "accepted", "others can");
});

/** A connection that is lost just when a table is asked for. */
function losing(table: string): Pool {
  const pool = serverPool();
  onTestFinished(() => pool.end());
  const query = pool.query.bind(pool) as (...args: unknown[]) => unknown;
  pool.query = ((config: { text: string }, ...rest: unknown[]) =>
    config.text.includes(table) ? Promise.reject(new Error("connection lost")) : query(config, ...rest)) as typeof pool.query;
  return pool;
}

test("if the password cannot be checked it is not a rejection, and the log has neither the email nor the password", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => errors.mockRestore());
  // The last table is only reached with the right password, which is also the name of the folder in every stack trace.
  for (const [table, password] of [
    ['"auth"."rate_limits"', "Secreta-1"],
    ['"auth"."users"', "Secreta-1"],
    ['"auth"."sessions"', ANA.password],
  ] as const) {
    errors.mockClear();
    assert.deepEqual(await postgresSessions(losing(table), OPTIONS).logIn({ ...ANA, password }, device()), { outcome: "unavailable", setCookie: [] }, table);
    const logged = inspect(errors.mock.calls, { depth: 10 });
    assert.ok(logged.includes("connection lost"), logged);
    assert.ok(!logged.includes(ANA.email) && !logged.includes("Secreta-1"), logged);
  }
});

test("if the session cannot be read it is an error, not a person without a session, and it does not have the token", async () => {
  const browser = withCookies((await sessions.logIn(ANA, device())).setCookie);
  const { rows } = await admin.query("select token from auth.sessions order by created_at desc limit 1");
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => errors.mockRestore());
  const failure = await postgresSessions(losing('"auth"."sessions"'), OPTIONS)
    .find(browser)
    .catch((error: unknown) => error);
  assert.ok(failure instanceof Error);
  assert.equal(failure.message, "connection lost");
  assert.ok(!inspect([failure, errors.mock.calls], { depth: 10 }).includes(rows[0].token));
});

test("nobody can sign up: people only get in by invitation (HU-02)", async () => {
  const before = await admin.query("select count(*)::int as n from auth.users");
  await assert.rejects(server.query("insert into auth.users (email) values ('intrusa@valle-real.example')"), { code: "42501" });
  assert.deepEqual((await admin.query("select count(*)::int as n from auth.users")).rows, before.rows);
});
