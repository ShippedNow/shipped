import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  date,
  index,
  integer,
  jsonb,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { createdAt, id, pgTable, ts, updatedAt } from "./columns";

// Planning tables are written by people and by MCP tools, always through @shipped/planning.
// Every root table carries organization_id, even though an instance holds one organization today.
// People archive rows (archived_at) rather than delete them. Only a platform admin deleting a whole
// organization removes rows, through the cascades on organization_id.
// `version` goes up by one on every write, so an edit based on an old read is refused.

const version = () => integer().notNull().default(1);
const archivedAt = () => ts();
const ownerId = () => uuid().references(() => user.id, { onDelete: "set null" });

export const organization = pgTable(
  "organization",
  {
    id: id(),
    name: text().notNull(),
    slug: text().notNull().unique(),
    // Hosted service: the email domain this organization owns (acme.com), lower case. The first
    // person to sign up from a domain creates its organization; later sign-ups join it. Null for
    // self-hosted organizations and ones a platform admin made without a domain.
    domain: text(),
    // Set by a platform admin. Members see a notice instead of the organization; data is kept.
    suspendedAt: ts(),
    suspendedReason: text(),
    // Feature keys are <prefix>-<number>, like SHP-142. The prefix is fixed once a key exists.
    featureKeyPrefix: text().notNull(),
    nextFeatureNumber: integer().notNull().default(1),
    nextInitiativeNumber: integer().notNull().default(1),
    settings: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    version: version(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("organization_domain_uq").on(t.domain)],
);

export const MEMBER_ROLES = ["admin", "member"] as const;

/**
 * Who belongs to which organization, and as what. One login can belong to several
 * organizations (the switcher lists them). Organization roles live here, not on user.
 */
export const member = pgTable(
  "member",
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text({ enum: MEMBER_ROLES }).notNull().default("member"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("member_org_user_uq").on(t.organizationId, t.userId),
    index("member_user_idx").on(t.userId),
  ],
);

export const productGroup = pgTable(
  "product_group",
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    key: text().notNull(),
    name: text().notNull(),
    version: version(),
    archivedAt: archivedAt(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("product_group_key_uq").on(t.organizationId, t.key)],
);

export const goal = pgTable(
  "goal",
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    // Company goals have no product group.
    productGroupId: uuid().references(() => productGroup.id),
    parentGoalId: uuid().references((): AnyPgColumn => goal.id),
    title: text().notNull(),
    timeFrame: text(),
    ownerId: ownerId(),
    version: version(),
    archivedAt: archivedAt(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("goal_parent_idx").on(t.parentGoalId),
    check("goal_not_own_parent", sql`${t.parentGoalId} is distinct from ${t.id}`),
  ],
);

export const initiative = pgTable(
  "initiative",
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    // <prefix>-I<number>, like SHP-I7. Never changes.
    key: text().notNull(),
    title: text().notNull(),
    description: text(),
    ownerId: ownerId(),
    leadGroupId: uuid().references(() => productGroup.id),
    targetStart: date(),
    targetEnd: date(),
    version: version(),
    archivedAt: archivedAt(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("initiative_key_uq").on(t.organizationId, t.key),
    check(
      "initiative_dates_ordered",
      sql`${t.targetStart} is null or ${t.targetEnd} is null or ${t.targetStart} <= ${t.targetEnd}`,
    ),
  ],
);

export const initiativeGoal = pgTable(
  "initiative_goal",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    initiativeId: uuid()
      .notNull()
      .references(() => initiative.id, { onDelete: "cascade" }),
    goalId: uuid()
      .notNull()
      .references(() => goal.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.initiativeId, t.goalId] }),
    index("initiative_goal_goal_idx").on(t.goalId),
  ],
);

export const release = pgTable(
  "release",
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    productGroupId: uuid()
      .notNull()
      .references(() => productGroup.id),
    name: text().notNull(),
    // The actual date is computed from evidence.
    targetDate: date(),
    version: version(),
    archivedAt: archivedAt(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("release_product_group_idx").on(t.productGroupId)],
);

export const feature = pgTable(
  "feature",
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    // <prefix>-<number>, like SHP-142. Opaque: no product group in it, because features move.
    // Never changes after it is issued.
    key: text().notNull(),
    title: text().notNull(),
    problem: text(),
    initiativeId: uuid().references(() => initiative.id),
    productGroupId: uuid()
      .notNull()
      .references(() => productGroup.id),
    releaseId: uuid().references(() => release.id),
    ownerId: ownerId(),
    gate: text(),
    targetDate: date(),
    version: version(),
    archivedAt: archivedAt(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("feature_key_uq").on(t.organizationId, t.key),
    index("feature_initiative_idx").on(t.initiativeId),
    index("feature_product_group_idx").on(t.productGroupId),
    index("feature_release_idx").on(t.releaseId),
  ],
);

/** Other keys a feature answers to, such as its Aha reference after import. */
export const featureKeyAlias = pgTable(
  "feature_key_alias",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    alias: text().notNull(),
    featureId: uuid()
      .notNull()
      .references(() => feature.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.alias] }),
    index("feature_key_alias_feature_idx").on(t.featureId),
  ],
);

export const DEPENDENCY_KINDS = ["blocks", "relates"] as const;

/** "from blocks to": `to` cannot finish before `from`. */
export const dependency = pgTable(
  "dependency",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    id: id(),
    fromFeatureId: uuid()
      .notNull()
      .references(() => feature.id, { onDelete: "cascade" }),
    toFeatureId: uuid()
      .notNull()
      .references(() => feature.id, { onDelete: "cascade" }),
    kind: text({ enum: DEPENDENCY_KINDS }).notNull(),
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("dependency_uq").on(t.fromFeatureId, t.toFeatureId, t.kind),
    index("dependency_to_idx").on(t.toFeatureId),
    check("dependency_not_self", sql`${t.fromFeatureId} <> ${t.toFeatureId}`),
  ],
);
