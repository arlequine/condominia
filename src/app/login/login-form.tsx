"use client";

import { useActionState } from "react";
import { Button } from "../../ui/button.tsx";
import { Input } from "../../ui/input.tsx";
import { Label } from "../../ui/label.tsx";
import { logInAction } from "../actions.ts";
import { FormMessage } from "../form-message.tsx";

export function LoginForm() {
  const [state, submit, pending] = useActionState(logInAction, null);
  return (
    <form action={submit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="email">Correo</Label>
        <Input id="email" name="email" type="email" autoComplete="username" defaultValue={state?.values.email} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Contraseña</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" />
      </div>
      <Button disabled={pending}>{pending ? "Entrando…" : "Entrar"}</Button>
      <FormMessage state={state} />
    </form>
  );
}
