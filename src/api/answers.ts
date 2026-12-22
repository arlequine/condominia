// What the API answers when something is not possible (specs/api.md, §5). Always the same shape.
import type { ContentfulStatusCode } from "hono/utils/http-status";

export interface ApiError {
  error: { code: string; message: string; problems?: { reason: string; label: string; message: string }[] };
}

export const failure = (code: string, message: string): ApiError => ({ error: { code, message } });

export const UNAUTHENTICATED = failure("UNAUTHENTICATED", "Inicia sesión para continuar");
export const DEACTIVATED = failure("DEACTIVATED", "Cuenta desactivada");
export const NO_ACCESS = failure("NO_ACCESS", "Tu cuenta no tiene acceso a CondominIA");
export const FORBIDDEN = failure("FORBIDDEN", "No tienes permiso");
export const NOT_FOUND = failure("NOT_FOUND", "Esa dirección no existe");
export const INVALID_REQUEST = failure("INVALID_REQUEST", "La petición no tiene la forma esperada");
export const TOO_LARGE = failure("TOO_LARGE", "La petición es demasiado grande");
export const UNAVAILABLE = failure("UNAVAILABLE", "No se pudieron cargar los datos. Inténtalo de nuevo en unos minutos");

/** The status of a rejection of the domain, by its type (API-05). */
export function statusOf(type: string): ContentfulStatusCode {
  if (type === "FORBIDDEN") return 403;
  if (type.endsWith("_NOT_FOUND")) return 404;
  if (type === "ALREADY_EXISTS") return 409;
  return 422;
}
