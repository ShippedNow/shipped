import { index, jsonb, text, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { createdAt, id, pgTable, ts, updatedAt } from "./columns";
import { organization } from "./planning";

/** One row per worker process, so the web app can tell whether background work is running. */
export const workerHeartbeat = pgTable("worker_heartbeat", {
  workerId: text().primaryKey(),
  release: text(),
  startedAt: ts().notNull(),
  lastSeenAt: ts().notNull(),
});

/**
 * Append-only record of every write (ADM-3): who, through which client, what changed.
 * Rows are never updated or deleted by the application.
 */
export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    // Kept when the person is removed: the name is copied into actor_name.
    actorId: uuid().references(() => user.id, { onDelete: "set null" }),
    actorName: text(),
    // web, mcp, import, system
    client: text().notNull(),
    // create, update, archive, restore, link, unlink
    action: text().notNull(),
    subjectType: text().notNull(),
    subjectId: uuid().notNull(),
    before: jsonb().$type<Record<string, unknown>>(),
    after: jsonb().$type<Record<string, unknown>>(),
    at: createdAt(),
  },
  (t) => [
    index("audit_log_subject_idx").on(t.subjectType, t.subjectId, t.at),
    index("audit_log_org_at_idx").on(t.organizationId, t.at),
  ],
);

/**
 * The GitHub App this instance uses, created from Admin through GitHub's manifest flow. One per
 * instance, because the app's webhook URL points at this instance. Secrets are encrypted with
 * AES-256-GCM (see apps/web/lib/secrets.ts) and are never sent to the browser.
 */
export const githubApp = pgTable("github_app", {
  id: id(),
  organizationId: uuid()
    .notNull()
    .unique()
    .references(() => organization.id, { onDelete: "cascade" }),
  appId: text().notNull(),
  slug: text().notNull(),
  name: text().notNull(),
  ownerLogin: text(),
  htmlUrl: text().notNull(),
  clientId: text(),
  clientSecretEnc: text(),
  privateKeyEnc: text().notNull(),
  webhookSecretEnc: text().notNull(),
  createdById: uuid().references(() => user.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const EMAIL_DOMAIN_RULES = ["block", "allow"] as const;

/**
 * Platform admins' changes to the built-in list of free and disposable email domains: "block"
 * refuses sign-up from a domain the list misses, "allow" lets in one the list wrongly includes.
 * Not tenant data, so there is no organization_id and no row-level security.
 */
export const emailDomainRule = pgTable("email_domain_rule", {
  domain: text().primaryKey(),
  kind: text({ enum: EMAIL_DOMAIN_RULES }).notNull(),
  note: text(),
  createdById: uuid().references(() => user.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

/**
 * What platform admins did across the service: suspensions, bans, deletions, impersonation.
 * Kept apart from audit_log, which belongs to one organization and is deleted with it.
 * Append-only.
 */
export const platformAudit = pgTable(
  "platform_audit",
  {
    id: id(),
    actorId: uuid().references(() => user.id, { onDelete: "set null" }),
    actorEmail: text().notNull(),
    // suspend, reactivate, delete, ban, unban, revoke_sessions, impersonate,
    // grant_admin, revoke_admin, domain_rule
    action: text().notNull(),
    // organization, user, email_domain
    subjectType: text().notNull(),
    subjectId: text().notNull(),
    // A readable name for the subject, kept after it is deleted.
    subjectLabel: text(),
    detail: jsonb().$type<Record<string, unknown>>(),
    at: createdAt(),
  },
  (t) => [index("platform_audit_at_idx").on(t.at)],
);
