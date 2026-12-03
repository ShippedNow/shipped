import { type Auth, createAuth } from "@shipped/auth";
import { getDb } from "./db";

const globalForAuth = globalThis as unknown as { shippedAuth?: Auth };

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/**
 * Other origins that may call the auth endpoints, comma separated. An instance answers on its
 * Fly hostname as well as its custom one (app.shipped.now), and sign-in should work on both.
 */
function trustedOrigins(): string[] {
  const own = process.env.FLY_APP_NAME ? [`https://${process.env.FLY_APP_NAME}.fly.dev`] : [];
  const extra = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [...own, ...extra];
}

/** Lazy, so that `next build` needs neither a database nor secrets. */
export function getAuth(): Auth {
  globalForAuth.shippedAuth ??= createAuth({
    db: getDb(),
    baseURL: required("BETTER_AUTH_URL"),
    secret: required("BETTER_AUTH_SECRET"),
    trustedOrigins: trustedOrigins(),
    nextCookies: true,
  });
  return globalForAuth.shippedAuth;
}

/** An absolute link into this instance, on its public origin (BETTER_AUTH_URL). */
export function appUrl(path: string): string {
  return new URL(path, required("BETTER_AUTH_URL")).toString();
}
