import { createHash, randomBytes } from "node:crypto";
import { asSystem, type Db, type OrgScope, schema, sql, type Tx, withOrg } from "@shipped/db";
import { and, desc, eq, gt, isNull } from "@shipped/db/orm";
import type { Auth } from "./index";
import { passwordProblem } from "./rules";

// Invitations bring people into one organization. There is no email delivery yet, so the admin
// copies the link and sends it themselves. Only a hash of the token is stored: a database read
// alone cannot be turned into a working link.
//
// Someone invited may already have a login (a consultant in two companies). They sign in first
// and then join; nobody can attach an existing account just by holding a link.

export const INVITE_DAYS = 7;
const ROLES = new Set(["admin", "member"]);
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

/**
 * Creates an invitation into the scope's organization and returns the raw token, which is shown
 * once. Inviting an address that already has an open invitation here revokes the old one.
 */
export async function createInvitation(
  scope: OrgScope,
  input: { email: string; name?: string | null; role?: string | null; invitedById: string },
): Promise<InviteResult> {
  const email = normalizeEmail(input.email ?? "");
  if (!EMAIL.test(email)) return { ok: false, field: "email", message: "Enter an email address." };
  const role = input.role || "member";
  if (!ROLES.has(role)) return { ok: false, field: "role", message: "Choose a role." };
  const name = input.name?.trim() || null;
  if (name && name.length > 120)
    return { ok: false, field: "name", message: "Keep the name under 120 characters." };

  const token = randomBytes(32).toString("base64url");
  return withOrg(scope, async (tx) => {
    const already = await tx
      .select({ id: schema.member.id })
      .from(schema.member)
      .innerJoin(schema.user, eq(schema.user.id, schema.member.userId))
      .where(
        and(
          eq(schema.member.organizationId, scope.organizationId),
          sql`lower(${schema.user.email}) = ${email}`,
        ),
      )
      .limit(1);
    if (already.length)
      return {
        ok: false,
        field: "email",
        message: "Someone with that email is already in this organization.",
      } as const;
    await tx
      .update(schema.invitation)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(schema.invitation.organizationId, scope.organizationId),
          eq(schema.invitation.email, email),
          isNull(schema.invitation.acceptedAt),
          isNull(schema.invitation.revokedAt),
        ),
      );
    const [row] = await tx
      .insert(schema.invitation)
      .values({
        organizationId: scope.organizationId,
        email,
        name,
        role,
        tokenHash: hashInviteToken(token),
        invitedById: input.invitedById,
        expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
      })
      .returning();
    if (!row) throw new Error("invitation insert returned nothing");
    return { ok: true, token, invitation: row } as const;
  });
}

/** The organization's invitations that can still be accepted, newest first. */
export async function listOpenInvitations(scope: OrgScope) {
  return withOrg(scope, (tx) =>
    tx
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
          eq(schema.invitation.organizationId, scope.organizationId),
          isNull(schema.invitation.acceptedAt),
          isNull(schema.invitation.revokedAt),
          gt(schema.invitation.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(schema.invitation.createdAt)),
  );
}

export async function revokeInvitation(scope: OrgScope, id: string): Promise<void> {
  await withOrg(scope, (tx) =>
    tx
      .update(schema.invitation)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(schema.invitation.id, id),
          eq(schema.invitation.organizationId, scope.organizationId),
          isNull(schema.invitation.acceptedAt),
        ),
      ),
  );
}

export type OpenInvitation = Invitation & {
  organizationName: string;
  organizationSlug: string;
  /** Whether a login already exists for the invited address. */
  accountExists: boolean;
};

/**
 * The invitation a link points at, if it can still be used. Looked up by token across
 * organizations, because the link is all the visitor has.
 */
export async function findOpenInvitation(db: Db, token: string): Promise<OpenInvitation | null> {
  if (!token || token.length > 100) return null;
  return asSystem(db, async (tx) => {
    const [row] = await tx
      .select({
        invitation: schema.invitation,
        organizationName: schema.organization.name,
        organizationSlug: schema.organization.slug,
      })
      .from(schema.invitation)
      .innerJoin(schema.organization, eq(schema.organization.id, schema.invitation.organizationId))
      .where(eq(schema.invitation.tokenHash, hashInviteToken(token)));
    const inv = row?.invitation;
    if (!row || !inv || inv.acceptedAt || inv.revokedAt || inv.expiresAt <= new Date()) return null;
    const users = await tx
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(sql`lower(${schema.user.email}) = ${inv.email}`)
      .limit(1);
    return {
      ...inv,
      organizationName: row.organizationName,
      organizationSlug: row.organizationSlug,
      accountExists: users.length > 0,
    };
  });
}

export type AcceptResult =
  | { ok: true; email: string; organizationSlug: string }
  | {
      ok: false;
      reason: "gone" | "invalid" | "sign_in" | "wrong_account";
      field?: string;
      message: string;
    };

const GONE = {
  ok: false,
  reason: "gone",
  message: "This invitation has expired or was already used. Ask an admin for a new link.",
} as const;

type LockedInvite = { invitation: Invitation; organizationSlug: string };

async function lockInvite(tx: Tx, token: string): Promise<LockedInvite | null> {
  const [row] = await tx
    .select({ invitation: schema.invitation, organizationSlug: schema.organization.slug })
    .from(schema.invitation)
    .innerJoin(schema.organization, eq(schema.organization.id, schema.invitation.organizationId))
    .where(eq(schema.invitation.tokenHash, hashInviteToken(token)))
    .for("update", { of: schema.invitation });
  const inv = row?.invitation;
  if (!row || !inv || inv.acceptedAt || inv.revokedAt || inv.expiresAt <= new Date()) return null;
  return row;
}

async function join(tx: Tx, invitation: Invitation, userId: string) {
  await tx
    .insert(schema.member)
    .values({
      organizationId: invitation.organizationId,
      userId,
      role: invitation.role as "admin" | "member",
    })
    .onConflictDoNothing();
  await tx
    .update(schema.invitation)
    .set({ acceptedAt: new Date(), acceptedUserId: userId })
    .where(eq(schema.invitation.id, invitation.id));
}

/**
 * Creates a login for someone new, with the password they chose, and joins them to the
 * organization. The invitation row is locked, so a link clicked twice at once makes one account.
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

  return asSystem(db, async (tx) => {
    const locked = await lockInvite(tx, input.token);
    if (!locked) return GONE;
    const { invitation } = locked;
    const taken = await tx
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(sql`lower(${schema.user.email}) = ${invitation.email}`)
      .limit(1);
    if (taken.length)
      return {
        ok: false,
        reason: "sign_in",
        message: "You already have a login. Sign in, then open this link again to join.",
      } as const;
    try {
      // Server-side call with no headers, which the admin plugin allows. It writes through Better
      // Auth's own pool; the row lock is held until this transaction ends, after the user exists.
      const { user } = await auth.api.createUser({
        body: {
          name,
          email: invitation.email,
          password: input.password,
          role: "user",
          // An admin vouched for this address by inviting it; the link is their proof of it.
          data: { emailVerified: true },
        },
      });
      await join(tx, invitation, user.id);
      return {
        ok: true,
        email: invitation.email,
        organizationSlug: locked.organizationSlug,
      } as const;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not create the account.";
      return { ok: false, reason: "invalid", message } as const;
    }
  });
}

/** Joins a signed-in person to the invitation's organization, if the invite is for their email. */
export async function joinWithInvitation(
  db: Db,
  input: { token: string; userId: string; email: string },
): Promise<AcceptResult> {
  return asSystem(db, async (tx) => {
    const locked = await lockInvite(tx, input.token);
    if (!locked) return GONE;
    if (normalizeEmail(input.email) !== locked.invitation.email)
      return {
        ok: false,
        reason: "wrong_account",
        message: `This invitation is for ${locked.invitation.email}. Sign in with that address to accept it.`,
      } as const;
    await join(tx, locked.invitation, input.userId);
    return {
      ok: true,
      email: locked.invitation.email,
      organizationSlug: locked.organizationSlug,
    } as const;
  });
}
