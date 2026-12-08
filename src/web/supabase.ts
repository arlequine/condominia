// Supabase, only to know who is asking: the data comes from Postgres (ADR-0012).
import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { CookieMethodsServer } from "@supabase/ssr";
import { env } from "./env.ts";

export function supabaseClient(cookies: CookieMethodsServer) {
  return createServerClient(env("SUPABASE_URL"), env("SUPABASE_PUBLISHABLE_KEY"), {
    cookies,
    // No code in the browser uses the session, so none can read it.
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
  });
}
