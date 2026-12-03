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
      .references(() => organization.id),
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
    .references(() => organization.id),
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
