import type { Session } from "@shipped/auth";
import type { PlatformActor } from "@shipped/planning";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { platformHost, platformOrigin } from "./platform-host";
import { getSession } from "./session";

export { platformHost };

// The master admin area. On the hosted service it lives on its own hostname
// (PLATFORM_ADMIN_HOST=admin.shipped.now): the proxy rewrites that host's paths to /platform,
// and /platform is a 404 everywhere else. The admin host has its own sign-in, so its session
// cookie never reaches the app. Without PLATFORM_ADMIN_HOST (local development, self-hosted)
// the area is at /platform on the app itself.

/** A link inside the admin area: "/orgs" on the admin host, "/platform/orgs" elsewhere. */
export function platformHref(path = "/"): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  if (platformHost()) return p;
  return p === "/" ? "/platform" : `/platform${p}`;
}

/** An absolute link to the admin area, for the app's top bar. */
export function platformUrl(): string {
  return platformOrigin() ?? "/platform";
}

/** Whether this request came in on the admin host. */
export async function onPlatformHost(): Promise<boolean> {
  const host = platformHost();
  if (!host) return false;
  const h = await headers();
  return (h.get("host") ?? "").split(":")[0]?.toLowerCase() === host;
}

export type PlatformPage = { session: Session; actor: PlatformActor };

/**
 * For every page and action in the admin area. Signed out: to sign-in. Signed in but not a
 * platform admin, or in an impersonation session: a 404, so the area doesn't announce itself.
 */
export async function requirePlatformAdmin(): Promise<PlatformPage> {
  const session = await getSession();
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(platformHref("/"))}`);
  const s = session.session as { impersonatedBy?: string | null };
  if (session.user.role !== "admin" || !session.user.emailVerified || s.impersonatedBy) notFound();
  return { session, actor: { id: session.user.id, email: session.user.email } };
}
