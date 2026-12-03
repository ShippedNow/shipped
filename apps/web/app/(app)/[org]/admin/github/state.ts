import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// CSRF protection for the manifest flow. The start route puts a random state in an httpOnly
// cookie and in the URL GitHub returns to; the callback accepts a code only when both match, so
// nobody can hand an admin a code for an app they made themselves.

export const STATE_COOKIE = "shipped_github_state";
/** The cookie lives on the organization's GitHub admin path, such as /acme/admin/github. */
export function stateCookiePath(slug: string): string {
  return `/${slug}/admin/github`;
}
/** The manifest code itself expires after an hour. */
export const STATE_MAX_AGE = 60 * 60;

export function newState(): string {
  return randomBytes(24).toString("base64url");
}

export function stateMatches(fromCookie: string | undefined, fromUrl: string | null): boolean {
  if (!fromCookie || !fromUrl) return false;
  const a = createHash("sha256").update(fromCookie).digest();
  const b = createHash("sha256").update(fromUrl).digest();
  return timingSafeEqual(a, b);
}
