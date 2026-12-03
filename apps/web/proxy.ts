import { getSessionCookie } from "@shipped/auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

// Next 16 proxy (formerly middleware). It only checks that a session cookie exists, so people
// without one go straight to sign-in. Pages and routes still check the session for real.
// Routes that take large bodies (webhooks, MCP, uploads) must stay out of the matcher: the
// proxy truncates request bodies over 10 MB without an error.
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  const url = new URL("/sign-in", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!api/|_next/|sign-in|sign-up|forgot-password|reset-password|setup|invite/|favicon.ico|robots.txt).*)",
  ],
};
