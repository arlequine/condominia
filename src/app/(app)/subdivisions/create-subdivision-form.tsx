// Client Component: it reacts while the user watches ("Guardando…", the error without reloading).
// What it receives travels to the browser, so it only gets what it shows.
"use client";

import { useActionState } from "react";
import { Button } from "../../../ui/button.tsx";
import { Input } from "../../../ui/input.tsx";
import { Label } from "../../../ui/label.tsx";
import { createSubdivisionAction } from "../../actions.ts";
import { FormMessage } from "../../form-message.tsx";
import { SelectField } from "../select-field.tsx";
import type { Option } from "../select-field.tsx";

export function CreateSubdivisionForm({ sections }: { sections: Option[] }) {
  const [state, submit, saving] = useActionState(createSubdivisionAction, null);
  return (
    <form action={submit} className="grid gap-4">
      <SelectField label="Sección" name="sectionId" options={sections} state={state} />
      <div className="grid gap-2">
        <Label htmlFor="name">Nombre</Label>
        <Input id="name" name="name" autoComplete="off" defaultValue={state?.values.name} />
      </div>
      <Button disabled={saving}>{saving ? "Guardando…" : "Crear"}</Button>
      <FormMessage state={state} />
    </form>
  );
}
