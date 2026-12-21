// Who is asking and what they can do, for pages and actions (specs/acceso.md).
import "server-only";
import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { accessOf } from "../access/access.ts";
import type { Access } from "../access/access.ts";
import type { AuthOutcome } from "../access/log-in.ts";
import { findProfile } from "../access/postgres/postgres-access.ts";
import { sessions, transactAs } from "./database.ts";

/** The access of whoever is asking; without a session, they go to log in (L-05). Once per request (L-03). */
export const requireAccess = cache(async (): Promise<Access> => {
  // A page cannot set cookies: src/proxy.ts has already renewed the session.
  const { userId } = await sessions().find(await headers());
  if (userId === null) redirect("/login");
  return accessOf(userId, await findProfile(transactAs(userId)));
});

export async function authenticate(email: string, password: string): Promise<AuthOutcome> {
  const { outcome, setCookie } = await sessions().logIn({ email, password }, await headers());
  await sendCookies(setCookie);
  return outcome;
}

export async function endSession(): Promise<void> {
  const { setCookie } = await sessions().logOut(await headers());
  await sendCookies(setCookie);
}

async function sendCookies(setCookie: string[]): Promise<void> {
  const store = await cookies();
  for (const header of setCookie) {
    for (const [name, cookie] of parseSetCookieHeader(header)) store.set(name, cookie.value, toCookieOptions(cookie));
  }
}
