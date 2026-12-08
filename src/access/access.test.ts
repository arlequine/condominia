// specs/acceso.md, the scenarios that need neither a database nor a browser.
import assert from "node:assert/strict";
import { test } from "vitest";
import { err, ok } from "../catalog/types.ts";
import type { AdminScope, ResidentialId, UserId } from "../catalog/types.ts";
import { accessOf } from "./access.ts";
import { logIn } from "./log-in.ts";
import type { AuthOutcome } from "./log-in.ts";

const ANA = "ana" as UserId;
const SCOPES: AdminScope[] = [{ kind: "residential", id: "residential-1" as ResidentialId }];

function authenticator(outcome: AuthOutcome) {
  const calls: [string, string][] = [];
  return {
    calls,
    authenticate: async (email: string, password: string) => {
      calls.push([email, password]);
      return outcome;
    },
  };
}

test("Escenario 1: correo y contraseña correctos", async () => {
  const { authenticate, calls } = authenticator("accepted");
  assert.deepEqual(await logIn({ email: " ANA@valle-real.example ", password: " Secreta " }, authenticate), ok(undefined));
  assert.deepEqual(calls, [["ana@valle-real.example", " Secreta "]]); // the password, untouched
});

test("Escenario 2: faltan datos", async () => {
  const { authenticate, calls } = authenticator("accepted");
  for (const credentials of [
    { email: "", password: "x" },
    { email: "  ", password: "x" },
    { email: "ana@valle-real.example", password: "" },
  ]) {
    assert.deepEqual(await logIn(credentials, authenticate), err({ message: "Indica tu correo y tu contraseña" }));
  }
  assert.deepEqual(calls, []);
});

test("Escenario 3: correo o contraseña incorrectos", async () => {
  const result = await logIn({ email: "ana@valle-real.example", password: "x" }, authenticator("rejected").authenticate);
  assert.deepEqual(result, err({ message: "El correo o la contraseña no son correctos" }));
});

test("Escenario 4: el servicio no responde", async () => {
  const result = await logIn({ email: "ana@valle-real.example", password: "x" }, authenticator("unavailable").authenticate);
  assert.deepEqual(result, err({ message: "No se pudo iniciar sesión. Inténtalo de nuevo en unos minutos" }));
});

test("Escenario 5: el rol sale de la cuenta o de los ámbitos", () => {
  for (const role of ["resident", "guard"] as const) {
    assert.deepEqual(accessOf(ANA, { account: { role, status: "active" }, scopes: [] }), { kind: "granted", actor: { id: ANA, role, scopes: [] } });
    // One person, one role: an account's actor never carries scopes.
    assert.deepEqual(accessOf(ANA, { account: { role, status: "active" }, scopes: SCOPES }), { kind: "granted", actor: { id: ANA, role, scopes: [] } });
  }
  assert.deepEqual(accessOf(ANA, { account: null, scopes: SCOPES }), { kind: "granted", actor: { id: ANA, role: "admin", scopes: SCOPES } });
});

test("Escenario 6: cuenta desactivada", () => {
  for (const scopes of [[], SCOPES]) {
    assert.deepEqual(accessOf(ANA, { account: { role: "resident", status: "deactivated" }, scopes }), { kind: "deactivated" });
  }
});

test("Escenario 7: sesión sin acceso", () => {
  assert.deepEqual(accessOf(ANA, { account: null, scopes: [] }), { kind: "none" });
  for (const scopes of [[], SCOPES]) {
    assert.deepEqual(accessOf(ANA, { account: { role: "resident", status: "invited" }, scopes }), { kind: "none" });
  }
});
