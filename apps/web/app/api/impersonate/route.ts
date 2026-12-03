import { redeemImpersonation } from "@shipped/auth";
import { type NextRequest, NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";

// The app side of "Sign in as" (see packages/auth/src/impersonation.ts): trades the one-time
// code from the master admin area for a support session on the app's own hostname.
export async function GET(request: NextRequest) {
  const adminHost = process.env.PLATFORM_ADMIN_HOST?.trim().toLowerCase();
  const host = (request.headers.get("host") ?? "").split(":")[0]?.toLowerCase();
  if (adminHost && host === adminHost) return new NextResponse(null, { status: 404 });
  const code = request.nextUrl.searchParams.get("code") ?? "";
  const result = await redeemImpersonation(getAuth(), getDb(), code);
  if (!result.ok)
    return new NextResponse(
      "This sign-in link has expired or was already used. Start again from the master admin area.",
      {
        status: 410,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      },
    );
  const response = NextResponse.redirect(new URL("/", request.url), 303);
  for (const cookie of result.setCookies) response.headers.append("set-cookie", cookie);
  response.headers.set("cache-control", "no-store");
  response.headers.set("referrer-policy", "no-referrer");
  return response;
}
