import { createHash, timingSafeEqual } from "node:crypto";
import { hasAnyPlatformAdmin, hasAnyUser } from "@shipped/auth";
import { getDb } from "./db";
import { mode } from "./mode";

/**
 * The first admin can only be created with SHIPPED_SETUP_CODE, so a stranger who reaches an
 * empty instance first cannot claim it. Without the variable, setup is closed.
 */
export function setupCodeConfigured(): boolean {
  return Boolean(process.env.SHIPPED_SETUP_CODE);
}

export function setupCodeMatches(input: string): boolean {
  const expected = process.env.SHIPPED_SETUP_CODE;
  if (!expected) return false;
  // Hash both sides so the comparison takes the same time whatever the lengths.
  const a = createHash("sha256").update(input.trim()).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Whether the setup page can still create the first platform admin. Self-hosted: until anyone
 * has a login. Hosted: customers sign up on their own, so until a platform admin exists.
 */
export async function setupOpen(): Promise<boolean> {
  return mode() === "hosted" ? !(await hasAnyPlatformAdmin(getDb())) : !(await hasAnyUser(getDb()));
}
