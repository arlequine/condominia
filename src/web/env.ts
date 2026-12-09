import "server-only";

/** Read when used, not when loaded: the build does not need them. */
export function env(name: "DATABASE_URL" | "SUPABASE_URL" | "SUPABASE_PUBLISHABLE_KEY" | "VOYAGE_API_KEY" | "SITE_INSPECTOR_ROOT"): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable ${name}. Copia .env.example a .env.local.`);
  return value;
}
