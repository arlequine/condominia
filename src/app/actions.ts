// Server Actions: a form calls them from the browser, but they run on the server. Anyone can call them with
// anything, so each one checks who is asking and trusts nothing it receives.
"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logIn } from "../access/log-in.ts";
import { createSubdivision } from "../catalog/create-subdivision.ts";
import { PostgresCatalog } from "../catalog/postgres/postgres-catalog.ts";
import type { AuditEntryId, SectionId, SubdivisionId, UnitId } from "../catalog/types.ts";
import { transactAs } from "../web/database.ts";
import { authenticate, endSession, requireAccess } from "../web/session.ts";

/** What a form shows after being sent. `at` tells one answer from the next, even if they say the same. */
export type FormState = { ok: boolean; message: string; at: number } | null;

const answer = (ok: boolean, message: string): FormState => ({ ok, message, at: Date.now() });

/** A form field can also be missing or a file. */
function text(form: FormData, field: string): string {
  const value = form.get(field);
  return typeof value === "string" ? value : "";
}

export async function logInAction(_previous: FormState, form: FormData): Promise<FormState> {
  const result = await logIn({ email: text(form, "email"), password: text(form, "password") }, authenticate);
  if (!result.ok) return answer(false, result.error.message);
  redirect("/");
}

export async function logOutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}

const ids = {
  newSubdivisionId: () => randomUUID() as string as SubdivisionId,
  newUnitId: () => randomUUID() as string as UnitId,
  newAuditEntryId: () => randomUUID() as string as AuditEntryId,
};

export async function createSubdivisionAction(_previous: FormState, form: FormData): Promise<FormState> {
  const access = await requireAccess();
  // Deactivated after loading the page: shown again, it tells them so.
  if (access.kind !== "granted") redirect("/");

  const { actor } = access;
  const result = await createSubdivision(
    { actor, sectionId: text(form, "sectionId") as SectionId, name: text(form, "name") },
    { repo: new PostgresCatalog(transactAs(actor.id)), ids, clock: { now: () => new Date() } },
  );
  if (!result.ok) return answer(false, result.error.message);
  revalidatePath("/");
  return answer(true, `Privada ${result.value.name} creada`);
}
