import { FEATURE_STATES } from "@shipped/core";
import { date, index, integer, jsonb, primaryKey, real, text, uuid } from "drizzle-orm/pg-core";
import { id, pgTable, ts } from "./columns";
import { feature, organization } from "./planning";

// Computed tables are written only by the status engine. They can be dropped and rebuilt from
// evidence, transitions and links, so nothing here is the only copy of anything.

/** The current computed status of each feature. One row per feature. */
export const featureStatus = pgTable("feature_status", {
  organizationId: uuid()
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  featureId: uuid()
    .primaryKey()
    .references(() => feature.id, { onDelete: "cascade" }),
  state: text({ enum: FEATURE_STATES }).notNull(),
  // 0 to 1. Null when there are no work items or spec tasks to measure.
  progress: real(),
  lastActivityAt: ts(),
  flags: text().array().notNull().default([]),
  forecastDate: date(),
  // The one sentence the UI shows beside the state.
  reason: text().notNull(),
  // The evidence_item ids behind the value, for "show me why".
  evidenceRefs: uuid().array().notNull().default([]),
  ruleVersion: integer().notNull(),
  computedAt: ts().notNull().defaultNow(),
});

/** Past computed rows. A row is written whenever state, flags or rule version change. */
export const featureStatusHistory = pgTable(
  "feature_status_history",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    id: id(),
    featureId: uuid()
      .notNull()
      .references(() => feature.id, { onDelete: "cascade" }),
    state: text({ enum: FEATURE_STATES }).notNull(),
    flags: text().array().notNull().default([]),
    reason: text().notNull(),
    ruleVersion: integer().notNull(),
    computedAt: ts().notNull(),
  },
  (t) => [index("feature_status_history_feature_idx").on(t.featureId, t.computedAt)],
);

export const ROLLUP_SUBJECTS = ["initiative", "goal", "release"] as const;
export const ROLLUP_HEALTH = ["on_track", "at_risk", "off_track"] as const;

/** Health of initiatives, goals and releases, rolled up from their features. */
export const rollupStatus = pgTable(
  "rollup_status",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    subjectType: text({ enum: ROLLUP_SUBJECTS }).notNull(),
    subjectId: uuid().notNull(),
    health: text({ enum: ROLLUP_HEALTH }).notNull(),
    // Features by state, and flag counts: { states: { building: 3, ... }, flags: { late: 1 } }.
    counts: jsonb().$type<Record<string, Record<string, number>>>().notNull().default({}),
    computedAt: ts().notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.subjectType, t.subjectId] })],
);
