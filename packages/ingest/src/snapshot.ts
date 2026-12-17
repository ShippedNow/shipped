import { type ItemRef, type ItemSnapshot, parseSnapshot } from "@shipped/connectors";
import { type Db, schema, sql, type Tx, withOrg } from "@shipped/db";
import { and, eq } from "@shipped/db/orm";

// Applying snapshots to evidence_item. Rules (PRD, "Ingestion rules"):
// - Idempotent on item plus source version: a snapshot is applied only when its version is newer.
//   Equal is a no-op, older is stale and dropped, so out-of-order fetches can't roll state back.
// - Changes to tracked fields become evidence_transition rows, for "what changed" and throughput.
// - A 404 is a delete: markGone sets a tombstone. A later, newer snapshot brings the item back.
// - Edges resolve whichever item arrives first: each item keeps its declared edge refs, and an
//   arriving item picks up edges that others already declared to it.

export interface SourceContext {
  db: Db | Tx;
  organizationId: string;
  sourceId: string;
}

export type ApplyOutcome = "inserted" | "updated" | "restored" | "unchanged" | "stale";

/** Fields whose changes are recorded as transitions. */
const TRACKED = ["state", "title", "landedCommit"] as const;
type Tracked = (typeof TRACKED)[number];
const FIELD_NAMES: Record<Tracked, string> = {
  state: "state",
  title: "title",
  landedCommit: "landed_commit",
};

/** Serialises work on one item, so two jobs fetching it at once can't interleave. */
async function lockItem(tx: Tx, sourceId: string, kind: string, externalId: string) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`evidence:${sourceId}:${kind}:${externalId}`}))`,
  );
}

async function findItem(tx: Tx, sourceId: string, kind: string, externalId: string) {
  const [row] = await tx
    .select()
    .from(schema.evidenceItem)
    .where(
      and(
        eq(schema.evidenceItem.sourceId, sourceId),
        eq(schema.evidenceItem.kind, kind as ItemSnapshot["kind"]),
        eq(schema.evidenceItem.externalId, externalId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function applySnapshot(
  ctx: SourceContext,
  input: { snapshot: ItemSnapshot; sourceScopeId?: string | null; now?: Date },
): Promise<{ outcome: ApplyOutcome; itemId: string }> {
  const snap = parseSnapshot(input.snapshot);
  const now = input.now ?? new Date();
  return withOrg({ db: ctx.db, organizationId: ctx.organizationId }, async (tx) => {
    await lockItem(tx, ctx.sourceId, snap.kind, snap.externalId);
    const existing = await findItem(tx, ctx.sourceId, snap.kind, snap.externalId);

    const values = {
      sourceScopeId: input.sourceScopeId ?? existing?.sourceScopeId ?? null,
      sourceVersion: snap.sourceVersion,
      url: snap.url,
      title: snap.title,
      state: snap.state,
      rawState: snap.rawState,
      landedCommit: snap.landedCommit ?? null,
      attrs: snap.attrs,
      edgeRefs: snap.edges,
      openedAt: snap.openedAt ?? null,
      closedAt: snap.closedAt ?? null,
      deletedAt: null,
      fetchedAt: now,
    };
    const transitions: { field: string; oldValue: string | null; newValue: string | null }[] = [];
    let itemId: string;
    let outcome: ApplyOutcome;

    if (!existing) {
      const [row] = await tx
        .insert(schema.evidenceItem)
        .values({
          ...values,
          organizationId: ctx.organizationId,
          sourceId: ctx.sourceId,
          kind: snap.kind,
          externalId: snap.externalId,
        })
        .returning({ id: schema.evidenceItem.id });
      if (!row) throw new Error("evidence_item insert returned nothing");
      itemId = row.id;
      outcome = "inserted";
      transitions.push({ field: "state", oldValue: null, newValue: snap.state });
    } else {
      itemId = existing.id;
      const deleted = existing.deletedAt !== null;
      // Versions sort as text within one item (the contract requires it). An equal version on a
      // tombstoned item means the source answered after a mistaken 404: bring it back.
      if (snap.sourceVersion < existing.sourceVersion) return { outcome: "stale", itemId };
      if (snap.sourceVersion === existing.sourceVersion && !deleted)
        return { outcome: "unchanged", itemId };

      for (const f of TRACKED) {
        const before = existing[f] ?? null;
        const after = values[f] ?? null;
        if (before !== after)
          transitions.push({ field: FIELD_NAMES[f], oldValue: before, newValue: after });
      }
      if (deleted) transitions.push({ field: "deleted", oldValue: "true", newValue: null });
      await tx.update(schema.evidenceItem).set(values).where(eq(schema.evidenceItem.id, itemId));
      outcome = deleted ? "restored" : "updated";
    }

    if (transitions.length > 0) {
      await tx.insert(schema.evidenceTransition).values(
        transitions.map((t) => ({
          ...t,
          organizationId: ctx.organizationId,
          evidenceItemId: itemId,
          // First sighting dates from when the item opened at the source, when known.
          occurredAt: outcome === "inserted" ? (snap.openedAt ?? now) : now,
        })),
      );
    }
    await syncEdges(tx, ctx, itemId, snap);
    return { outcome, itemId };
  });
}

/** Replaces the item's outgoing edges, and resolves edges other items declared to it. */
async function syncEdges(tx: Tx, ctx: SourceContext, itemId: string, snap: ItemSnapshot) {
  const { evidenceEdge, evidenceItem } = schema;
  await tx.delete(evidenceEdge).where(eq(evidenceEdge.fromItemId, itemId));

  const rows: {
    fromItemId: string;
    toItemId: string;
    kind: ItemSnapshot["edges"][number]["kind"];
  }[] = [];
  for (const edge of snap.edges) {
    const target = await findItem(tx, ctx.sourceId, edge.to.kind, edge.to.externalId);
    if (target) rows.push({ fromItemId: itemId, toItemId: target.id, kind: edge.kind });
  }

  // Items in this source that declared an edge to this one before it existed.
  const pointer = JSON.stringify([{ to: { kind: snap.kind, externalId: snap.externalId } }]);
  const declaring = await tx
    .select({ id: evidenceItem.id, edgeRefs: evidenceItem.edgeRefs })
    .from(evidenceItem)
    .where(
      and(
        eq(evidenceItem.sourceId, ctx.sourceId),
        sql`${evidenceItem.edgeRefs} @> ${pointer}::jsonb`,
      ),
    );
  for (const from of declaring) {
    if (from.id === itemId) continue;
    for (const e of from.edgeRefs) {
      if (e.to.kind === snap.kind && e.to.externalId === snap.externalId)
        rows.push({
          fromItemId: from.id,
          toItemId: itemId,
          kind: e.kind as (typeof rows)[number]["kind"],
        });
    }
  }

  if (rows.length > 0)
    await tx
      .insert(evidenceEdge)
      .values(rows.map((r) => ({ ...r, organizationId: ctx.organizationId })))
      .onConflictDoNothing();
}

export type GoneOutcome = "deleted" | "already_deleted" | "unknown";

/**
 * Records that the source answered 404 for an item. Keeps the row and its links, sets the
 * tombstone, and logs a transition. Rules leave tombstoned items out.
 */
export async function markGone(
  ctx: SourceContext,
  ref: ItemRef,
  now: Date = new Date(),
): Promise<{ outcome: GoneOutcome; itemId: string | null }> {
  return withOrg({ db: ctx.db, organizationId: ctx.organizationId }, async (tx) => {
    await lockItem(tx, ctx.sourceId, ref.kind, ref.externalId);
    const existing = await findItem(tx, ctx.sourceId, ref.kind, ref.externalId);
    if (!existing) return { outcome: "unknown", itemId: null };
    if (existing.deletedAt) return { outcome: "already_deleted", itemId: existing.id };
    await tx
      .update(schema.evidenceItem)
      .set({ deletedAt: now, fetchedAt: now })
      .where(eq(schema.evidenceItem.id, existing.id));
    await tx.insert(schema.evidenceTransition).values({
      organizationId: ctx.organizationId,
      evidenceItemId: existing.id,
      field: "deleted",
      oldValue: null,
      newValue: "true",
      occurredAt: now,
    });
    return { outcome: "deleted", itemId: existing.id };
  });
}
