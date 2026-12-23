/** The one of .dev.vars.example: anyone can read it on GitHub. */
export const PUBLIC_SECRET = "local-only-secret-not-for-any-deployment";

const THIS_MACHINE = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * The secret, unless it is the public one and people open the app from somewhere else (acceso §6). It looks at the address
 * and not at NODE_ENV: the E2E run the built app, with the public secret, on this machine.
 */
export function sessionSecret(secret: string, baseUrl: string): string {
  if (secret === PUBLIC_SECRET && !THIS_MACHINE.has(new URL(baseUrl).hostname)) {
    throw new Error("BETTER_AUTH_SECRET es el valor público de .dev.vars.example. Genera uno propio: openssl rand -base64 32");
  }
  return secret;
}
