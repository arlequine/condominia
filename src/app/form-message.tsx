import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import { Alert, AlertTitle } from "../ui/alert.tsx";
import type { FormState } from "./actions.ts";

export function FormMessage({ state }: { state: FormState }) {
  if (!state) return null;
  // The key makes it a new element, so a screen reader announces the same message twice.
  return (
    <Alert key={state.at} variant={state.ok ? "default" : "destructive"} role={state.ok ? "status" : "alert"}>
      {state.ok ? <CircleCheckIcon /> : <CircleAlertIcon />}
      <AlertTitle className="line-clamp-none whitespace-pre-line">{state.message}</AlertTitle>
    </Alert>
  );
}
