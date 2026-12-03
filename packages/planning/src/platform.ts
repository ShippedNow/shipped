import { asSystem, type Db, type Executor, schema, sql } from "@shipped/db";
import { and, desc, eq, ilike, inArray, or } from "@shipped/db/orm";
import type { Organization } from "./base";
import { invalid, notFound } from "./context";

// The master admin area (admin.shipped.now): the people who run the service see every
// organization and login, and can suspend, delete, ban and impersonate. Every function here
// crosses organizations, so callers must have checked that the person is a platform admin
// (user.role "admin"). Each change is written to platform_audit, which outlives organizations.

export type PlatformActor = { id: string; email: string };

export type PlatformAuditEntry = {
  action:
    | "suspend"
    | "reactivate"
    | "delete"
    | "ban"
    | "unban"
    | "revoke_sessions"
    | "impersonate"
    | "grant_admin"
    | "revoke_admin"
    | "domain_rule";
  subjectType: "organization" | "user" | "email_domain";
  subjectId: string;
  subjectLabel?: string | null;
  detail?: Record<string, unknown> | null;
};

export async function recordPlatformAudit(
  db: Executor,
  actor: PlatformActor,
  entry: PlatformAuditEntry,
): Promise<void> {
  await db.insert(schema.platformAudit).values({
    actorId: actor.id,
    actorEmail: actor.email,
    action: entry.action,
    subjectType: entry.subjectType,
    subjectId: entry.subjectId,
    subjectLabel: entry.subjectLabel ?? null,
    detail: entry.detail ?? null,
  });
}

export async function listPlatformAudit(db: Db, limit = 200) {
  return db.select().from(schema.platformAudit).orderBy(desc(schema.platformAudit.at)).limit(limit);
}

export type PlatformOrganizationRow = Organization & {
  memberCount: number;
  featureCount: number;
  lastActivityAt: Date | null;
};

function like(q: string) {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export async function listOrganizationsForPlatform(
  db: Db,
  opts: { q?: string } = {},
): Promise<PlatformOrganizationRow[]> {
  const q = opts.q?.trim();
  return asSystem(db, async (tx) => {
    const memberCount = tx
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.member)
      .where(eq(schema.member.organizationId, schema.organization.id));
    const featureCount = tx
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.feature)
      .where(eq(schema.feature.organizationId, schema.organization.id));
    const lastActivity = tx
      .select({ at: sql<Date>`max(${schema.auditLog.at})` })
      .from(schema.auditLog)
      .where(eq(schema.auditLog.organizationId, schema.organization.id));
    const rows = await tx
      .select({
        organization: schema.organization,
        memberCount: sql<number>`(${memberCount})`,
        featureCount: sql<number>`(${featureCount})`,
        lastActivityAt: sql<string | null>`(${lastActivity})`,
      })
      .from(schema.organization)
      .where(
        q
          ? or(
              ilike(schema.organization.name, like(q)),
              ilike(schema.organization.slug, like(q)),
              ilike(schema.organization.domain, like(q)),
            )
          : undefined,
      )
      .orderBy(desc(schema.organization.createdAt));
    return rows.map((r) => ({
      ...r.organization,
      memberCount: Number(r.memberCount),
      featureCount: Number(r.featureCount),
      lastActivityAt: r.lastActivityAt ? new Date(r.lastActivityAt) : null,
    }));
  });
}

export type PlatformMemberRow = {
  userId: string;
  name: string;
  email: string;
  role: "admin" | "member";
  banned: boolean;
  platformAdmin: boolean;
  joinedAt: Date;
};

export async function getOrganizationForPlatform(
  db: Db,
  id: string,
): Promise<{ organization: Organization; members: PlatformMemberRow[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return asSystem(db, async (tx) => {
    const [organization] = await tx
      .select()
      .from(schema.organization)
      .where(eq(schema.organization.id, id));
    if (!organization) return null;
    const members = await tx
      .select({
        userId: schema.member.userId,
        name: schema.user.name,
        email: schema.user.email,
        role: schema.member.role,
        banned: sql<boolean>`coalesce(${schema.user.banned}, false)`,
        platformAdmin: sql<boolean>`${schema.user.role} = 'admin'`,
        joinedAt: schema.member.createdAt,
      })
      .from(schema.member)
      .innerJoin(schema.user, eq(schema.user.id, schema.member.userId))
      .where(eq(schema.member.organizationId, id))
      .orderBy(schema.member.createdAt);
    return { organization, members };
  });
}

async function lockOrganization(tx: Executor, id: string): Promise<Organization> {
  const [org] = await tx
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.id, id))
    .for("update");
  if (!org) throw notFound("organization");
  return org;
}

/** Locks members out of an organization, keeping everything in it. */
export async function suspendOrganization(
  db: Db,
  actor: PlatformActor,
  input: { id: string; reason?: string | null },
): Promise<void> {
  const reason = input.reason?.trim().slice(0, 500) || null;
  await asSystem(db, async (tx) => {
    const org = await lockOrganization(tx, input.id);
    if (org.suspendedAt) return;
    await tx
      .update(schema.organization)
      .set({ suspendedAt: new Date(), suspendedReason: reason })
      .where(eq(schema.organization.id, org.id));
    await recordPlatformAudit(tx, actor, {
      action: "suspend",
      subjectType: "organization",
      subjectId: org.id,
      subjectLabel: org.name,
      detail: reason ? { reason } : null,
    });
  });
}

export async function reactivateOrganization(
  db: Db,
  actor: PlatformActor,
  input: { id: string },
): Promise<void> {
  await asSystem(db, async (tx) => {
    const org = await lockOrganization(tx, input.id);
    if (!org.suspendedAt) return;
    await tx
      .update(schema.organization)
      .set({ suspendedAt: null, suspendedReason: null })
      .where(eq(schema.organization.id, org.id));
    await recordPlatformAudit(tx, actor, {
      action: "reactivate",
      subjectType: "organization",
      subjectId: org.id,
      subjectLabel: org.name,
    });
  });
}

/**
 * Deletes an organization and everything in it, through the cascades on organization_id.
 * Logins stay: people may belong to other organizations. The caller must have the admin type
 * the organization's name; it is checked again here.
 */
export async function deleteOrganization(
  db: Db,
  actor: PlatformActor,
  input: { id: string; confirmName: string },
): Promise<void> {
  await asSystem(db, async (tx) => {
    const org = await lockOrganization(tx, input.id);
    if (input.confirmName.trim() !== org.name)
      throw invalid("confirmName", `Type the organization's name, ${org.name}, to delete it.`);
    const [{ n: members } = { n: 0 }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.member)
      .where(eq(schema.member.organizationId, org.id));
    await tx.delete(schema.organization).where(eq(schema.organization.id, org.id));
    await recordPlatformAudit(tx, actor, {
      action: "delete",
      subjectType: "organization",
      subjectId: org.id,
      subjectLabel: org.name,
      detail: { slug: org.slug, domain: org.domain, members },
    });
  });
}

export type PlatformUserRow = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  platformAdmin: boolean;
  banned: boolean;
  banReason: string | null;
  createdAt: Date;
  lastSeenAt: Date | null;
  memberships: { organizationId: string; name: string; slug: string; role: string }[];
};

export async function listUsersForPlatform(
  db: Db,
  opts: { q?: string; adminsOnly?: boolean; limit?: number } = {},
): Promise<PlatformUserRow[]> {
  const q = opts.q?.trim();
  return asSystem(db, async (tx) => {
    const lastSeen = tx
      .select({ at: sql`max(${schema.session.updatedAt})` })
      .from(schema.session)
      .where(eq(schema.session.userId, schema.user.id));
    const users = await tx
      .select({
        user: schema.user,
        lastSeenAt: sql<string | null>`(${lastSeen})`,
      })
      .from(schema.user)
      .where(
        and(
          q ? or(ilike(schema.user.email, like(q)), ilike(schema.user.name, like(q))) : undefined,
          opts.adminsOnly ? eq(schema.user.role, "admin") : undefined,
        ),
      )
      .orderBy(desc(schema.user.createdAt))
      .limit(opts.limit ?? 500);
    const ids = users.map((u) => u.user.id);
    const memberships = ids.length
      ? await tx
          .select({
            userId: schema.member.userId,
            organizationId: schema.organization.id,
            name: schema.organization.name,
            slug: schema.organization.slug,
            role: schema.member.role,
          })
          .from(schema.member)
          .innerJoin(schema.organization, eq(schema.organization.id, schema.member.organizationId))
          .where(inArray(schema.member.userId, ids))
          .orderBy(schema.organization.name)
      : [];
    return users.map(({ user, lastSeenAt }) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      platformAdmin: user.role === "admin",
      banned: Boolean(user.banned),
      banReason: user.banReason ?? null,
      createdAt: user.createdAt,
      lastSeenAt: lastSeenAt ? new Date(lastSeenAt) : null,
      memberships: memberships.filter((m) => m.userId === user.id).map(({ userId: _u, ...m }) => m),
    }));
  });
}

export async function getUserForPlatform(db: Db, id: string): Promise<PlatformUserRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [user] = await db
    .select({ email: schema.user.email })
    .from(schema.user)
    .where(eq(schema.user.id, id));
  if (!user) return null;
  const rows = await listUsersForPlatform(db, { q: user.email, limit: 50 });
  return rows.find((r) => r.id === id) ?? null;
}

/** Headline numbers for the admin area's front page. */
export async function platformTotals(db: Db) {
  return asSystem(db, async (tx) => {
    const [row] = await tx
      .execute<{
        organizations: number;
        suspended: number;
        users: number;
        unverified: number;
        new_users_7d: number;
        new_orgs_7d: number;
      }>(sql`
      select
        (select count(*)::int from organization) as organizations,
        (select count(*)::int from organization where suspended_at is not null) as suspended,
        (select count(*)::int from "user") as users,
        (select count(*)::int from "user" where not email_verified) as unverified,
        (select count(*)::int from "user" where created_at > now() - interval '7 days') as new_users_7d,
        (select count(*)::int from organization where created_at > now() - interval '7 days') as new_orgs_7d
    `)
      .then((r) => (Array.isArray(r) ? r : r.rows));
    return row;
  });
}
