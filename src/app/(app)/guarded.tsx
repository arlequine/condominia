// Every page goes through here, whatever the menu shows (specs/consultas.md, C-01 and C-02).
import type { ReactNode } from "react";
import type { Actor } from "../../catalog/types.ts";
import { canOpen } from "../../dashboards/pages.ts";
import type { PagePath } from "../../dashboards/pages.ts";
import { Alert, AlertTitle } from "../../ui/alert.tsx";
import { requireAccess } from "../../web/session.ts";

/** `children` is a function: what it reads is not read until the access is checked. */
export async function Guarded({ path, children }: { path: PagePath; children: (actor: Actor) => ReactNode }) {
  const access = await requireAccess();
  if (access.kind !== "granted") return null; // The layout says why.
  if (!canOpen(access.actor.role, path)) {
    return (
      <Alert variant="destructive">
        <AlertTitle>No tienes permiso</AlertTitle>
      </Alert>
    );
  }
  return children(access.actor);
}
