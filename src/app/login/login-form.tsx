"use client";

import { useActionState } from "react";
import { logInAction } from "../actions.ts";

export function LoginForm() {
  const [state, submit, pending] = useActionState(logInAction, null);
  return (
    <form action={submit}>
      <p>
        <label>
          Correo <input name="email" type="email" autoComplete="username" />
        </label>
      </p>
      <p>
        <label>
          Contraseña <input name="password" type="password" autoComplete="current-password" />
        </label>
      </p>
      <button disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
      {state && (
        <p key={state.at} role="alert">
          {state.message}
        </p>
      )}
    </form>
  );
}
