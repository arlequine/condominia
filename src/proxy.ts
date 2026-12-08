// Runs before each page (Next.js 16 calls "proxy" what used to be "middleware"). It only renews a session about
// to expire, because pages cannot set cookies. It does not decide who gets in: each page and action does that.
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { supabaseClient } from "./web/supabase.ts";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = supabaseClient({
    getAll: () => request.cookies.getAll(),
    setAll: (changes, headers) => {
      // For the page about to render…
      for (const { name, value } of changes) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      // …and for the browser.
      for (const { name, value, options } of changes) response.cookies.set(name, value, options);
      for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico).*)",
};
