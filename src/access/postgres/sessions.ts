// Who a person is: passwords and sessions, with better-auth over our own tables (ADR-0026). What they can do is decided
// by ../access.ts, on every request. It knows nothing of the web framework: headers come in, Set-Cookie headers go out.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import type { UserId } from "../../catalog/types.ts";
import { withoutParameters } from "../../postgres/database.ts";
import { credentials, rateLimits, sessions, users, verifications } from "../../postgres/schema.ts";
import type { AuthOutcome } from "../log-in.ts";

export interface SessionOptions {
  secret: string;
  /** Where people open the app: its cookies are only for it. */
  baseUrl: string;
  /** Cookies only over HTTPS. Browsers make an exception for localhost. */
  secureCookies: boolean;
}

export interface Sessions {
  logIn(credentials: { email: string; password: string }, request: Headers): Promise<{ outcome: AuthOutcome; setCookie: string[] }>;
  /** `setCookie` renews a session in use, or forgets one that ended. */
  find(request: Headers): Promise<{ userId: UserId | null; setCookie: string[] }>;
  /** Only this device. It ends in the database too: a copy of the cookie is worth nothing. */
  logOut(request: Headers): Promise<{ setCookie: string[] }>;
}

/** Whose attempts are counted (acceso §6). Cloudflare writes it, over whatever the browser sent. */
export const ADDRESS_HEADER = "cf-connecting-ip";
export const MAX_LOGINS = 30;
const LOGIN_WINDOW_SECONDS = 5 * 60;

/** What Postgres said, without the parameters of the query: here they are emails and the tokens of sessions. */
function cleaned(error: unknown): unknown {
  // better-auth may wrap what Drizzle had already wrapped.
  return withoutParameters(error instanceof Error && error.cause instanceof DrizzleQueryError ? error.cause : error);
}

export function postgresSessions(pool: Pool, { secret, baseUrl, secureCookies }: SessionOptions): Sessions {
  const auth = betterAuth({
    secret,
    baseURL: baseUrl,
    database: drizzleAdapter(drizzle(pool), {
      provider: "pg",
      schema: { user: users, session: sessions, account: credentials, verification: verifications, rateLimit: rateLimits },
    }),
    // Closed: people only get in by invitation (HU-02).
    emailAndPassword: { enabled: true, disableSignUp: true },
    // In the database, so that every server counts the same attempts.
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: { "/sign-in/email": { window: LOGIN_WINDOW_SECONDS, max: MAX_LOGINS } },
    },
    advanced: { useSecureCookies: secureCookies, database: { generateId: "uuid" }, ipAddress: { ipAddressHeaders: [ADDRESS_HEADER] } },
    telemetry: { enabled: false },
    // Left to itself, it logs the errors of the database whole, with their parameters. They come out here instead.
    logger: { disabled: true },
    onAPIError: { throw: true },
  });

  return {
    async logIn(login, request) {
      // Through the handler, not auth.api: only the handler counts the attempts.
      const headers = new Headers({ "content-type": "application/json", origin: new URL(baseUrl).origin });
      for (const name of [ADDRESS_HEADER, "user-agent"]) {
        const value = request.get(name);
        if (value !== null) headers.set(name, value);
      }
      try {
        const response = await auth.handler(new Request(new URL("/api/auth/sign-in/email", baseUrl), { method: "POST", headers, body: JSON.stringify(login) }));
        if (response.ok) return { outcome: "accepted", setCookie: response.headers.getSetCookie() };
        // 400: not even an email. 401: no such account, or not its password; it never says which (L-02).
        if (response.status === 400 || response.status === 401) return { outcome: "rejected", setCookie: [] };
        console.error("No se pudo comprobar la contraseña:", response.status);
      } catch (error) {
        console.error("No se pudo comprobar la contraseña:", cleaned(error));
      }
      return { outcome: "unavailable", setCookie: [] };
    },

    async find(request) {
      const { headers, response } = await auth.api.getSession({ headers: request, returnHeaders: true }).catch((error: unknown) => {
        throw cleaned(error);
      });
      return { userId: (response?.user.id as UserId | undefined) ?? null, setCookie: headers.getSetCookie() };
    },

    async logOut(request) {
      const { headers } = await auth.api.signOut({ headers: request, returnHeaders: true });
      return { setCookie: headers.getSetCookie() };
    },
  };
}
