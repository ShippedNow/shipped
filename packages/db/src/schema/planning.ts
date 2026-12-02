import { date, index, jsonb, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, pgTable, updatedAt } from "./columns";

// Planning tables are written by people and by MCP tools.
// Every root table carries organization_id, even though an instance holds one organization today.
// owner_id columns have no foreign key yet: the user table arrives with auth.

export const organization = pgTable("organization", {
  id: id(),
  name: text().notNull(),
  slug: text().notNull().unique(),
  settings: jsonb().$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const productGroup = pgTable(
  "product_group",
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organization.id),
    key: text().notNull(),
    name: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("product_group_key_uq").on(t.organizationId, t.key)],
);

export const goal = pgTable("goal", {
  id: id(),
  organizationId: uuid()
    .notNull()
    .references(() => organization.id),
  // Company goals have no product group.
  productGroupId: uuid().references(() => productGroup.id),
  parentGoalId: uuid(),
  title: text().notNull(),
  timeFrame: text(),
  ownerId: uuid(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const initiative = pgTable(
  "initiative",
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organization.id),
    key: text().notNull(),
    title: text().notNull(),
    ownerId: uuid(),
    leadGroupId: uuid().references(() => productGroup.id),
    targetStart: date(),
    targetEnd: date(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("initiative_key_uq").on(t.organizationId, t.key)],
);

export const initiativeGoal = pgTable(
  "initiative_goal",
  {
    initiativeId: uuid()
      .notNull()
      .references(() => initiative.id, { onDelete: "cascade" }),
    goalId: uuid()
      .notNull()
      .references(() => goal.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.initiativeId, t.goalId] })],
);

export const release = pgTable("release", {
  id: id(),
  organizationId: uuid()
    .notNull()
    .references(() => organization.id),
  productGroupId: uuid()
    .notNull()
    .references(() => productGroup.id),
  name: text().notNull(),
  // The actual date is computed from evidence.
  targetDate: date(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const feature = pgTable(
  "feature",
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organization.id),
    // Stable and human readable, like PL-142. Never changes after first use.
    key: text().notNull(),
    title: text().notNull(),
    problem: text(),
    initiativeId: uuid().references(() => initiative.id),
    productGroupId: uuid()
      .notNull()
      .references(() => productGroup.id),
    releaseId: uuid().references(() => release.id),
    ownerId: uuid(),
    gate: text(),
    targetDate: date(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("feature_key_uq").on(t.organizationId, t.key),
    index("feature_initiative_idx").on(t.initiativeId),
    index("feature_product_group_idx").on(t.productGroupId),
  ],
);

export const dependency = pgTable(
  "dependency",
  {
    id: id(),
    fromFeatureId: uuid()
      .notNull()
      .references(() => feature.id, { onDelete: "cascade" }),
    toFeatureId: uuid()
      .notNull()
      .references(() => feature.id, { onDelete: "cascade" }),
    kind: text({ enum: ["blocks", "relates"] }).notNull(),
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("dependency_uq").on(t.fromFeatureId, t.toFeatureId, t.kind)],
);
