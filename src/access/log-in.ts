// Log in with email and password (specs/acceso.md, L-01 and L-02).
import { normalizeEmail } from "../accounts/email.ts";
import { err, ok } from "../catalog/types.ts";
import type { Result } from "../catalog/types.ts";

/** `unavailable`: the password could not be checked, so nothing is known about it. */
export type AuthOutcome = "accepted" | "rejected" | "unavailable";

export type Authenticate = (email: string, password: string) => Promise<AuthOutcome>;

export async function logIn(
  credentials: { email: string; password: string },
  authenticate: Authenticate,
): Promise<Result<void, { message: string }>> {
  const email = normalizeEmail(credentials.email);
  if (email === "" || credentials.password === "") return err({ message: "Indica tu correo y tu contraseña" });

  const outcome = await authenticate(email, credentials.password);
  if (outcome === "accepted") return ok(undefined);
  return err({
    message:
      outcome === "rejected"
        ? "El correo o la contraseña no son correctos"
        : "No se pudo iniciar sesión. Inténtalo de nuevo en unos minutos",
  });
}
