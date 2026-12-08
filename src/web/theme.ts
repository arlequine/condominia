// The theme lives in a cookie, not in localStorage: the server reads it and the page arrives already themed.
import "server-only";
import { cookies } from "next/headers";

export type Theme = "light" | "dark";

const COOKIE = "theme";
const ONE_YEAR = 60 * 60 * 24 * 365;

/** Anyone can edit a cookie or a form: whatever is not "dark" is light. */
export const toTheme = (value: string | undefined): Theme => (value === "dark" ? "dark" : "light");

export async function currentTheme(): Promise<Theme> {
  return toTheme((await cookies()).get(COOKIE)?.value);
}

/** Only in a Server Action: pages cannot set cookies. */
export async function saveTheme(theme: Theme): Promise<void> {
  (await cookies()).set(COOKIE, theme, {
    maxAge: ONE_YEAR,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}
