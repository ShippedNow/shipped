// The master admin area's hostname (PLATFORM_ADMIN_HOST, e.g. admin.shipped.now), apart from
// platform.ts so lib/auth.ts can use it without an import cycle.

export function platformHost(): string | null {
  return process.env.PLATFORM_ADMIN_HOST?.trim().toLowerCase() || null;
}

/** The admin host's origin, with the app's own scheme and port (http://admin.localhost:3000 locally). */
export function platformOrigin(): string | null {
  const host = platformHost();
  if (!host) return null;
  const app = new URL(process.env.BETTER_AUTH_URL ?? "https://app.shipped.now");
  return `${app.protocol}//${host}${app.port ? `:${app.port}` : ""}`;
}
