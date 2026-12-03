import { createHash, randomBytes } from "node:crypto";
import { type Db, schema, sql } from "@shipped/db";
import { and, desc, eq, gt, isNull } from "@shipped/db/orm";
import type { Auth } from "./index";
import { passwordProblem } from "./rules";

// Invitations replace admins typing other people's passwords. There is no email delivery yet,
// so the admin copies the link and sends it themselves. Only a hash of the token is stored: a
// database read alone cannot be turned into a working link.

export const INVITE_DAYS = 7;
const ROLES = new Set(["admin", "user"]);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type Invitation = typeof schema.invitation.$inferSelect;

export type InviteResult =
  | { ok: true; token: string; invitation: Invitation }
  | { ok: false; field?: string; message: string };

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function emailTaken(db: Db, email: string): Promise<boolean> {
  const rows = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(sql`lower(${schema.user.email}) = ${email}`)
    .limit(1);
  return rows.length > 0;
}

/**
 * Creates an invitation and returns the raw token, which is shown once. Inviting an address that
 * already has an open invitation revokes the old one, so only the newest link works.
 */
export async function createInvitation(
  db: Db,
  input: { email: string; name?: string | null; role?: string | null; invitedById: string },
): Promise<InviteResult> {
  const email = normalizeEmail(input.email ?? "");
  if (!EMAIL.test(email)) return { ok: false, field: "email", message: "Enter an email address." };
  const role = input.role || "user";
  if (!ROLES.has(role)) return { ok: false, field: "role", message: "Choose a role." };
  const name = input.name?.trim() || null;
  if (name && name.length > 120)
    return { ok: false, field: "name", message: "Keep the name under 120 characters." };
  if (await emailTaken(db, email))
    return { ok: false, field: "email", message: "Someone with that email already has access." };

  const token = randomBytes(32).toString("base64url");
  const invitation = await db.transaction(async (tx) => {
    await tx
      .update(schema.invitation)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(schema.invitation.email, email),
          isNull(schema.invitation.acceptedAt),
          isNull(schema.invitation.revokedAt),
        ),
      );
    const [row] = await tx
      .insert(schema.invitation)
      .values({
        email,
        name,
        role,
        tokenHash: hashInviteToken(token),
        invitedById: input.invitedById,
        expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
      })
      .returning();
    if (!row) throw new Error("invitation insert returned nothing");
    return row;
  });
  return { ok: true, token, invitation };
}

/** Invitations that can still be accepted, newest first. */
export async function listOpenInvitations(db: Db) {
  return db
    .select({
      id: schema.invitation.id,
      email: schema.invitation.email,
      name: schema.invitation.name,
      role: schema.invitation.role,
      expiresAt: schema.invitation.expiresAt,
      createdAt: schema.invitation.createdAt,
      invitedByName: schema.user.name,
    })
    .from(schema.invitation)
    .leftJoin(schema.user, eq(schema.user.id, schema.invitation.invitedById))
    .where(
      and(
        isNull(schema.invitation.acceptedAt),
        isNull(schema.invitation.revokedAt),
        gt(schema.invitation.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(schema.invitation.createdAt));
}

export async function revokeInvitation(db: Db, id: string): Promise<void> {
  await db
    .update(schema.invitation)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.invitation.id, id), isNull(schema.invitation.acceptedAt)));
}

/** The invitation a link points at, if it can still be used. */
export async function findOpenInvitation(db: Db, token: string): Promise<Invitation | null> {
  if (!token || token.length > 100) return null;
  const [row] = await db
    .select()
    .from(schema.invitation)
    .where(eq(schema.invitation.tokenHash, hashInviteToken(token)));
  if (!row || row.acceptedAt || row.revokedAt || row.expiresAt <= new Date()) return null;
  return row;
}

export type AcceptResult =
  | { ok: true; email: string }
  | { ok: false; reason: "gone" | "invalid"; field?: string; message: string };

/**
 * Turns an invitation into an account with the password the person chose. The row is locked, so
 * a link clicked twice at once creates one account.
 */
export async function acceptInvitation(
  auth: Auth,
  db: Db,
  input: { token: string; name: string; password: string },
): Promise<AcceptResult> {
  const name = input.name.trim();
  if (!name) return { ok: false, reason: "invalid", field: "name", message: "Enter your name." };
  if (name.length > 120)
    return {
      ok: false,
      reason: "invalid",
      field: "name",
      message: "Keep the name under 120 characters.",
    };
  const problem = passwordProblem(input.password);
  if (problem) return { ok: false, reason: "invalid", field: "password", message: problem };

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.invitation)
      .where(eq(schema.invitation.tokenHash, hashInviteToken(input.token)))
      .for("update");
    if (!row || row.acceptedAt || row.revokedAt || row.expiresAt <= new Date())
      return {
        ok: false,
        reason: "gone",
        message: "This invitation has expired or was already used. Ask an admin for a new link.",
      } as const;
    const taken = await tx
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(sql`lower(${schema.user.email}) = ${row.email}`)
      .limit(1);
    if (taken.length)
      return {
        ok: false,
        reason: "gone",
        message: "An account with this email already exists. Sign in instead.",
      } as const;
    try {
      // Server-side call with no headers, which the admin plugin allows. It writes through Better
      // Auth's own pool; the row lock is held until this transaction ends, after the user exists.
      const { user } = await auth.api.createUser({
        body: {
          name,
          email: row.email,
          password: input.password,
          role: row.role as "admin" | "user",
        },
      });
      await tx
        .update(schema.invitation)
        .set({ acceptedAt: new Date(), acceptedUserId: user.id })
        .where(eq(schema.invitation.id, row.id));
      return { ok: true, email: row.email } as const;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not create the account.";
      return { ok: false, reason: "invalid", message } as const;
    }
  });
}
