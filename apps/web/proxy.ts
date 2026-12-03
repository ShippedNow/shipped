import { getSessionCookie } from "@shipped/auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

// Next 16 proxy (formerly middleware). Two jobs:
//
// 1. The master admin area. With PLATFORM_ADMIN_HOST set (admin.shipped.now), that host serves
//    the pages under /platform at its root, plus sign-in and password reset; nothing else.
//    /platform is a 404 on every other host. Without it, /platform is served where it is.
// 2. People without a session cookie go straight to sign-in. This only checks that a cookie
//    exists; pages and routes still check the session for real.
//
// Routes that take large bodies (webhooks, MCP, uploads) must stay out of the matcher: the
// proxy truncates request bodies over 10 MB without an error.

const PUBLIC = /^\/(sign-in|sign-up|forgot-password|reset-password|setup|invite\/)/;
const ADMIN_HOST_PUBLIC = /^\/(sign-in|forgot-password|reset-password|setup)(\/|$)/;

// Host only, never X-Forwarded-Host, which a client can set to anything. Fly passes Host through.
function hostOf(request: NextRequest): string {
  const raw = request.headers.get("host") ?? "";
  return raw.split(":")[0]?.toLowerCase() ?? "";
}

function toSignIn(request: NextRequest, next: string) {
  const url = new URL("/sign-in", request.url);
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const adminHost = process.env.PLATFORM_ADMIN_HOST?.trim().toLowerCase();
  const onAdminHost = Boolean(adminHost) && hostOf(request) === adminHost;
  const isPlatformPath = path === "/platform" || path.startsWith("/platform/");

  if (adminHost && !onAdminHost && isPlatformPath)
    return new NextResponse("Not found", {
      status: 404,
      headers: { "content-type": "text/plain" },
    });

  if (onAdminHost) {
    if (ADMIN_HOST_PUBLIC.test(path)) return NextResponse.next();
    if (!getSessionCookie(request)) return toSignIn(request, path + request.nextUrl.search);
    const url = request.nextUrl.clone();
    url.pathname = isPlatformPath ? path : path === "/" ? "/platform" : `/platform${path}`;
    return NextResponse.rewrite(url);
  }

  if (PUBLIC.test(path) || getSessionCookie(request)) return NextResponse.next();
  return toSignIn(request, path + request.nextUrl.search);
}

export const config = {
  matcher: ["/((?!api/|_next/|favicon.ico|robots.txt).*)"],
};
