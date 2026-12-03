import { createHash, randomBytes } from "node:crypto";
import { type Db, schema } from "@shipped/db";
import { and, eq, gt, inArray } from "@shipped/db/orm";
import { serializeSignedCookie } from "better-call";
import type { Auth } from "./index";

// Support impersonation across two hostnames. The master admin area (admin.shipped.now) has its
// own sign-in, and its cookie never reaches the app. To look at the app as a customer, the admin
// area makes a one-time code (stored hashed, good for a minute) and sends the browser to the
// app's /api/impersonate, which trades it for a session as that person. The session carries
// impersonated_by, lasts an hour at most, and ends when the admin clicks "Stop".
//
// Better Auth's own impersonateUser swaps cookies on the host that calls it, which here would be
// the admin host; so the session is created through its internal adapter instead, with the same
// fields that endpoint sets.

export const IMPERSONATION_SECONDS = 60 * 60;
const CODE_SECONDS = 60;
const PREFIX = "impersonation:";

function hash(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export type StartResult = { ok: true; code: string } | { ok: false; message: string };

/** Makes the one-time code. The caller has already checked that adminId is a platform admin. */
export async function startImpersonation(
  db: Db,
  input: { adminId: string; targetUserId: string },
): Promise<StartResult> {
  if (input.adminId === input.targetUserId)
    return { ok: false, message: "That's you. Open the app normally." };
  const [target] = await db
    .select({ id: schema.user.id, role: schema.user.role, banned: schema.user.banned })
    .from(schema.user)
    .where(eq(schema.user.id, input.targetUserId));
  if (!target) return { ok: false, message: "No such user." };
  if (target.role === "admin")
    return { ok: false, message: "Master admins can't be impersonated." };
  if (target.banned) return { ok: false, message: "This user is banned. Unban them first." };
  const code = randomBytes(32).toString("base64url");
  await db.insert(schema.verification).values({
    identifier: `${PREFIX}${hash(code)}`,
    value: JSON.stringify({ adminId: input.adminId, userId: target.id }),
    expiresAt: new Date(Date.now() + CODE_SECONDS * 1000),
  });
  return { ok: true, code };
}

export type RedeemResult =
  | { ok: true; setCookies: string[]; userId: string; adminId: string }
  | { ok: false };

/**
 * Trades a code for an impersonation session and the Set-Cookie headers for it. A code works
 * once: it is deleted in the same statement that reads it.
 */
export async function redeemImpersonation(auth: Auth, db: Db, code: string): Promise<RedeemResult> {
  if (!code || code.length > 100) return { ok: false };
  const [row] = await db
    .delete(schema.verification)
    .where(
      and(
        eq(schema.verification.identifier, `${PREFIX}${hash(code)}`),
        gt(schema.verification.expiresAt, new Date()),
      ),
    )
    .returning();
  if (!row) return { ok: false };
  const { adminId, userId } = JSON.parse(row.value) as { adminId: string; userId: string };
  // Still a platform admin, and the target still fair game, at the moment of use.
  const people = await db
    .select({ id: schema.user.id, role: schema.user.role, banned: schema.user.banned })
    .from(schema.user)
    .where(inArray(schema.user.id, [adminId, userId]));
  const admin = people.find((p) => p.id === adminId);
  const target = people.find((p) => p.id === userId);
  if (
    admin?.role !== "admin" ||
    admin.banned ||
    !target ||
    target.role === "admin" ||
    target.banned
  )
    return { ok: false };

  const ctx = await auth.$context;
  const session = await ctx.internalAdapter.createSession(
    userId,
    true,
    {
      impersonatedBy: adminId,
      expiresAt: new Date(Date.now() + IMPERSONATION_SECONDS * 1000),
    },
    true,
  );
  if (!session) return { ok: false };
  const { sessionToken, dontRememberToken } = ctx.authCookies;
  const setCookies = [
    await serializeSignedCookie(sessionToken.name, session.token, ctx.secret, {
      ...sessionToken.attributes,
      maxAge: IMPERSONATION_SECONDS,
    }),
    // As Better Auth's own impersonation does: marks the session "don't remember me", which also
    // stops getSession from sliding its expiry forward past the hour.
    await serializeSignedCookie(
      dontRememberToken.name,
      "true",
      ctx.secret,
      dontRememberToken.attributes,
    ),
  ];
  return { ok: true, setCookies, userId, adminId };
}
