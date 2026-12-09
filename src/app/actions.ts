// Server Actions: a form calls them from the browser, but they run on the server. Anyone can call them with
// anything, so each one checks who is asking and trusts nothing it receives.
"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logIn } from "../access/log-in.ts";
import { startThread } from "../assistant/conversation.ts";
import { createSubdivision } from "../catalog/create-subdivision.ts";
import { createUnitBatch } from "../catalog/create-unit-batch.ts";
import { PostgresCatalog } from "../catalog/postgres/postgres-catalog.ts";
import type { Actor, AuditEntryId, SectionId, SubdivisionId, UnitId } from "../catalog/types.ts";
import { canOpen } from "../dashboards/pages.ts";
import { conversationsFor } from "../web/assistant.ts";
import { transactAs } from "../web/database.ts";
import { authenticate, endSession, requireAccess } from "../web/session.ts";
import { saveTheme, toTheme } from "../web/theme.ts";

/** What a form shows after being sent. `at` tells one answer from the next, even if they say the same. */
export type FormState = { ok: boolean; message: string; at: number; values: Record<string, string> } | null;

// React empties a form after each answer: `values` is what to write back, so a mistake does not erase the rest.
const done = (message: string): FormState => ({ ok: true, message, at: Date.now(), values: {} });
const failed = (message: string, values: Record<string, string>): FormState => ({ ok: false, message, at: Date.now(), values });

/** A form field can also be missing or a file. */
function text(form: FormData, field: string): string {
  const value = form.get(field);
  return typeof value === "string" ? value : "";
}

export async function logInAction(_previous: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email");
  const result = await logIn({ email, password: text(form, "password") }, authenticate);
  // Never the password: it would travel back to the browser.
  if (!result.ok) return failed(result.error.message, { email });
  redirect("/");
}

export async function logOutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}

/** Open to anyone, even without a session: it only changes how their own browser sees the page. */
export async function changeThemeAction(form: FormData): Promise<void> {
  await saveTheme(toTheme(text(form, "theme")));
}

const ids = {
  newSubdivisionId: () => randomUUID() as string as SubdivisionId,
  newUnitId: () => randomUUID() as string as UnitId,
  newAuditEntryId: () => randomUUID() as string as AuditEntryId,
};

function catalogDeps(actor: Actor) {
  return { repo: new PostgresCatalog(transactAs(actor.id)), ids, clock: { now: () => new Date() } };
}

export async function createSubdivisionAction(_previous: FormState, form: FormData): Promise<FormState> {
  const access = await requireAccess();
  // Deactivated after loading the page: shown again, it tells them so.
  if (access.kind !== "granted") redirect("/");

  const { actor } = access;
  const values = { sectionId: text(form, "sectionId"), name: text(form, "name") };
  const result = await createSubdivision({ actor, sectionId: values.sectionId as SectionId, name: values.name }, catalogDeps(actor));
  if (!result.ok) return failed(result.error.message, values);
  revalidatePath("/", "layout");
  return done(`Privada ${result.value.name} creada`);
}

/** One unit per line; empty lines do not count. */
export async function createUnitBatchAction(_previous: FormState, form: FormData): Promise<FormState> {
  const access = await requireAccess();
  if (access.kind !== "granted") redirect("/");

  const { actor } = access;
  const values = { subdivisionId: text(form, "subdivisionId"), labels: text(form, "labels") };
  const labels = values.labels.split(/\r?\n/).filter((line) => line.trim() !== "");
  const result = await createUnitBatch({ actor, subdivisionId: values.subdivisionId as SubdivisionId, labels }, catalogDeps(actor));
  if (!result.ok) {
    if (result.error.type !== "BATCH_REJECTED") return failed(result.error.message, values);
    // All of them (HU-01 R-06).
    return failed(result.error.problems.map((problem) => problem.message).join("\n"), values);
  }
  revalidatePath("/", "layout");
  const { length } = result.value.units;
  return done(length === 1 ? "1 vivienda agregada" : `${length} viviendas agregadas`);
}

/** "Nueva conversación", and after THREAD_NOT_FOUND (specs/asistente-reglamento.md §5). Always for whoever has the session (B-15). */
export async function startThreadAction(): Promise<{ threadId: string }> {
  const access = await requireAccess();
  if (access.kind !== "granted" || !canOpen(access.actor.role, "/assistant")) redirect("/");
  return startThread(conversationsFor(access.actor));
}
