"use client";

import { useActionState } from "react";
import { Button } from "../../../ui/button.tsx";
import { Label } from "../../../ui/label.tsx";
import { Textarea } from "../../../ui/textarea.tsx";
import { createUnitBatchAction } from "../../actions.ts";
import { FormMessage } from "../../form-message.tsx";
import { SelectField } from "../select-field.tsx";
import type { Option } from "../select-field.tsx";

export function CreateUnitsForm({ subdivisions }: { subdivisions: Option[] }) {
  const [state, submit, saving] = useActionState(createUnitBatchAction, null);
  return (
    <form action={submit} className="grid gap-4">
      <SelectField label="Privada" name="subdivisionId" options={subdivisions} state={state} />
      <div className="grid gap-2">
        <Label htmlFor="labels">Viviendas</Label>
        <Textarea id="labels" name="labels" aria-describedby="labels-help" className="max-h-60 min-h-32" defaultValue={state?.values.labels} />
        <p id="labels-help" className="text-sm text-muted-foreground">
          Una por línea. Si alguna tiene un error, no se guarda ninguna.
        </p>
      </div>
      <Button disabled={saving}>{saving ? "Guardando…" : "Agregar"}</Button>
      <FormMessage state={state} />
    </form>
  );
}
