// Runs before each page (Next.js 16 calls "proxy" what used to be "middleware"). It only renews a session in use,
// because pages cannot set cookies. It does not decide who gets in: each page and action does that.
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { sessions } from "./web/database.ts";

export async function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const { setCookie } = await sessions().find(request.headers);
  for (const cookie of setCookie) response.headers.append("set-cookie", cookie);
  return response;
}

export const config = {
  // The API renews the session by itself.
  matcher: "/((?!v1/|_next/static|_next/image|favicon.ico).*)",
};
