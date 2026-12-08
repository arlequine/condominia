// Client Component: it reacts while the user watches ("Guardando…", the error without reloading).
// What it receives travels to the browser, so it only gets what it shows.
"use client";

import { useActionState } from "react";
import { createSubdivisionAction } from "./actions.ts";

export function CreateSubdivisionForm({ sections }: { sections: { id: string; label: string }[] }) {
  const [state, submit, saving] = useActionState(createSubdivisionAction, null);
  return (
    <form action={submit}>
      <h2>Nueva privada</h2>
      <label>
        Sección{" "}
        <select name="sectionId">
          {sections.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>{" "}
      <label>
        Nombre <input name="name" autoComplete="off" />
      </label>{" "}
      <button disabled={saving}>{saving ? "Guardando…" : "Crear"}</button>
      {state && (
        <p key={state.at} role={state.ok ? "status" : "alert"}>
          {state.message}
        </p>
      )}
    </form>
  );
}
