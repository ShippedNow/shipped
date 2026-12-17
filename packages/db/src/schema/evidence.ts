import { EDGE_KINDS, EVIDENCE_KINDS } from "@shipped/core";
import { boolean, index, jsonb, real, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { createdAt, id, pgTable, ts, updatedAt } from "./columns";
import { feature, organization } from "./planning";

// Evidence tables are written only by connectors. People and MCP tools never write here.
// Items are keyed on the source's immutable IDs. Names and URLs are mutable attributes.

/** One row per connected ADO or GitHub organization. */
export const source = pgTable("source", {
  id: id(),
  organizationId: uuid()
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  kind: text().notNull(),
  name: text().notNull(),
  config: jsonb().$type<Record<string, unknown>>().notNull().default({}),
  cursor: jsonb().$type<Record<string, unknown>>(),
  status: text({ enum: ["active", "paused", "error"] })
    .notNull()
    .default("active"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** A project, repo or area path. Maps evidence to product groups and tracks webhook health. */
export const sourceScope = pgTable(
  "source_scope",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    id: id(),
    sourceId: uuid()
      .notNull()
      .references(() => source.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    externalId: text().notNull(),
    name: text(),
    productGroupIds: uuid().array().notNull().default([]),
    hookStatus: text({ enum: ["unknown", "healthy", "degraded", "disabled"] })
      .notNull()
      .default("unknown"),
    hookCheckedAt: ts(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("source_scope_external_uq").on(t.sourceId, t.kind, t.externalId)],
);

export const repo = pgTable(
  "repo",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    id: id(),
    sourceScopeId: uuid()
      .notNull()
      .references(() => sourceScope.id, { onDelete: "cascade" }),
    externalId: text().notNull(),
    name: text(),
    url: text(),
    mainlineBranch: text().notNull().default("main"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("repo_external_uq").on(t.sourceScopeId, t.externalId)],
);

/** What counts as production for part of a repo: a pipeline and stage, or an environment. */
export const deployable = pgTable("deployable", {
  organizationId: uuid()
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  id: id(),
  repoId: uuid()
    .notNull()
    .references(() => repo.id, { onDelete: "cascade" }),
  name: text().notNull(),
  pathGlobs: text().array().notNull().default([]),
  productionSignal: jsonb().$type<Record<string, unknown>>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Each webhook as received. A delivery is a hint to fetch current state, never the truth itself. */
export const rawDelivery = pgTable(
  "raw_delivery",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    id: id(),
    sourceId: uuid()
      .notNull()
      .references(() => source.id, { onDelete: "cascade" }),
    deliveryId: text().notNull(),
    eventType: text(),
    receivedAt: ts().notNull().defaultNow(),
    processedAt: ts(),
    headers: jsonb().$type<Record<string, string>>().notNull().default({}),
    payload: jsonb().notNull(),
  },
  (t) => [
    uniqueIndex("raw_delivery_uq").on(t.sourceId, t.deliveryId),
    // Kept 90 days: the purge job walks this index.
    index("raw_delivery_received_idx").on(t.receivedAt),
  ],
);

/** Latest snapshot of an item. Upserted only when source_version is newer than the stored one. */
export const evidenceItem = pgTable(
  "evidence_item",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    id: id(),
    sourceId: uuid()
      .notNull()
      .references(() => source.id, { onDelete: "cascade" }),
    sourceScopeId: uuid().references(() => sourceScope.id),
    kind: text({ enum: EVIDENCE_KINDS }).notNull(),
    externalId: text().notNull(),
    // ADO rev or GitHub updated_at, stored so that it sorts as text within one item.
    sourceVersion: text().notNull(),
    url: text(),
    title: text(),
    // Normalised state, and the state exactly as the source names it.
    state: text().notNull(),
    rawState: text(),
    landedCommit: text(),
    attrs: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    // The edges this item's latest snapshot declares, as source refs. evidence_edge holds the ones
    // whose target is already known; these let an edge resolve when its target arrives later.
    edgeRefs: jsonb()
      .$type<{ kind: string; to: { kind: string; externalId: string } }[]>()
      .notNull()
      .default([]),
    openedAt: ts(),
    closedAt: ts(),
    // Tombstone. A 404 from the source counts as a delete.
    deletedAt: ts(),
    fetchedAt: ts().notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("evidence_item_external_uq").on(t.sourceId, t.kind, t.externalId),
    index("evidence_item_scope_idx").on(t.sourceScopeId),
    index("evidence_item_edge_refs_idx").using("gin", t.edgeRefs),
  ],
);

/** Item history, for what changed, scope growth and throughput. */
export const evidenceTransition = pgTable(
  "evidence_transition",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    id: id(),
    evidenceItemId: uuid()
      .notNull()
      .references(() => evidenceItem.id, { onDelete: "cascade" }),
    field: text().notNull(),
    oldValue: text(),
    newValue: text(),
    occurredAt: ts().notNull(),
  },
  (t) => [index("evidence_transition_item_idx").on(t.evidenceItemId, t.occurredAt)],
);

export const evidenceEdge = pgTable(
  "evidence_edge",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    id: id(),
    fromItemId: uuid()
      .notNull()
      .references(() => evidenceItem.id, { onDelete: "cascade" }),
    toItemId: uuid()
      .notNull()
      .references(() => evidenceItem.id, { onDelete: "cascade" }),
    kind: text({ enum: EDGE_KINDS }).notNull(),
  },
  (t) => [
    uniqueIndex("evidence_edge_uq").on(t.fromItemId, t.toItemId, t.kind),
    index("evidence_edge_to_idx").on(t.toItemId),
  ],
);

/** Ties evidence to a feature. An item may link to more than one feature. */
export const link = pgTable(
  "link",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    id: id(),
    featureId: uuid()
      .notNull()
      .references(() => feature.id, { onDelete: "cascade" }),
    evidenceItemId: uuid()
      .notNull()
      .references(() => evidenceItem.id, { onDelete: "cascade" }),
    method: text({ enum: ["key", "tracker", "inherited", "suggested", "manual"] }).notNull(),
    confidence: real(),
    status: text({ enum: ["confirmed", "suggested", "rejected"] }).notNull(),
    // Who confirmed or rejected it. Null for links a rule made on its own.
    decidedBy: uuid().references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("link_uq").on(t.featureId, t.evidenceItemId),
    index("link_item_idx").on(t.evidenceItemId),
  ],
);

/** Marks work as "no feature": maintenance, fix, chore. */
export const workClass = pgTable("work_class", {
  organizationId: uuid()
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  evidenceItemId: uuid()
    .primaryKey()
    .references(() => evidenceItem.id, { onDelete: "cascade" }),
  category: text().notNull(),
  setBy: uuid().references(() => user.id, { onDelete: "set null" }),
  isAutomatic: boolean().notNull().default(false),
  createdAt: createdAt(),
});

/**
 * Maps an ADO or GitHub account to a Shipped user. Bot activity is ignored by the Stalled flag.
 * user_id stays null until someone matches the account, or forever for bots.
 */
export const externalIdentity = pgTable(
  "external_identity",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    id: id(),
    sourceId: uuid()
      .notNull()
      .references(() => source.id, { onDelete: "cascade" }),
    // The source's immutable account ID. login and displayName are mutable attributes.
    externalId: text().notNull(),
    login: text(),
    displayName: text(),
    userId: uuid().references(() => user.id, { onDelete: "set null" }),
    isBot: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("external_identity_uq").on(t.sourceId, t.externalId),
    index("external_identity_user_idx").on(t.userId),
  ],
);
