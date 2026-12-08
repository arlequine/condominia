// Who is asking and what they can do, for pages and actions (specs/acceso.md).
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { accessOf } from "../access/access.ts";
import type { Access } from "../access/access.ts";
import type { AuthOutcome } from "../access/log-in.ts";
import { findProfile } from "../access/postgres/postgres-access.ts";
import type { UserId } from "../catalog/types.ts";
import { transactAs } from "./database.ts";
import { supabaseClient } from "./supabase.ts";

async function requestClient() {
  const store = await cookies();
  return supabaseClient({
    getAll: () => store.getAll(),
    setAll: (changes) => {
      try {
        for (const { name, value, options } of changes) store.set(name, value, options);
      } catch {
        // A Server Component cannot set cookies. src/proxy.ts has already renewed the session.
      }
    },
  });
}

/** The access of whoever is asking; without a session, they go to log in (L-05). Once per request (L-03). */
export const requireAccess = cache(async (): Promise<Access> => {
  const supabase = await requestClient();
  // getClaims verifies the token's signature; getSession would trust the cookie.
  const { data } = await supabase.auth.getClaims();
  if (!data) redirect("/login");
  const userId = data.claims.sub as UserId;
  return accessOf(userId, await findProfile(transactAs(userId)));
});

const REJECTED = new Set(["invalid_credentials", "email_not_confirmed", "user_banned", "validation_failed"]);

export async function authenticate(email: string, password: string): Promise<AuthOutcome> {
  const supabase = await requestClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (!error) return "accepted";
  if (REJECTED.has(error.code ?? "")) return "rejected";
  console.error("No se pudo comprobar la contraseña:", error.code, error.message);
  return "unavailable";
}

export async function endSession(): Promise<void> {
  const supabase = await requestClient();
  // "local": only this device.
  await supabase.auth.signOut({ scope: "local" });
}
