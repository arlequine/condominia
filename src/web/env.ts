import "server-only";

/** Read when used, not when loaded: the build does not need them. */
export function env(name: "DATABASE_URL" | "BETTER_AUTH_SECRET" | "BETTER_AUTH_URL" | "VOYAGE_API_KEY" | "SITE_INSPECTOR_ROOT"): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable ${name}. Copia .env.example a .env.local.`);
  return value;
}
