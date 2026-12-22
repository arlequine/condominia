// What the browser knows of whoever is using it. Only to show it: what they can do is decided by the API every time.
import { shallowRef } from "vue";
import type { Role } from "../catalog/types.ts";

export type Session =
  | { kind: "unknown" }
  | { kind: "open"; role: Role; residentials: string[] }
  | { kind: "ended" }
  /** Without access: the only thing they see is why (acceso, scenarios 6 and 7). */
  | { kind: "blocked"; message: string };

export const session = shallowRef<Session>({ kind: "unknown" });

/** Any answer can bring the news: the access is checked on every request (acceso L-03). */
export function noteFailure(code: string, message: string): void {
  if (code === "UNAUTHENTICATED") session.value = { kind: "ended" };
  if (code === "DEACTIVATED" || code === "NO_ACCESS") session.value = { kind: "blocked", message };
}
