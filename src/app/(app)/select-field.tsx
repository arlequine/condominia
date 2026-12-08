import { Label } from "../../ui/label.tsx";
import { NativeSelect, NativeSelectOption } from "../../ui/native-select.tsx";
import type { FormState } from "../actions.ts";

export interface Option {
  id: string;
  label: string;
}

export function SelectField({ label, name, options, state }: { label: string; name: string; options: Option[]; state: FormState }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      {/* The key: when React empties the form, a <select> ignores its new defaultValue unless it is a new one. */}
      <NativeSelect key={state?.at} id={name} name={name} defaultValue={state?.values[name]}>
        {options.map((option) => (
          <NativeSelectOption key={option.id} value={option.id}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
