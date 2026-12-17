import type { ItemSnapshot } from "@shipped/connectors";
import { type Db, schema } from "@shipped/db";
import { eq } from "@shipped/db/orm";
import { createTestDatabase } from "@shipped/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applySnapshot, markGone, type SourceContext } from "./snapshot";

let db: Db;
let sys: Db;
let drop: () => Promise<void>;
let ctx: SourceContext;

beforeAll(async () => {
  ({ db, sys, drop } = await createTestDatabase());
  const [org] = await sys
    .insert(schema.organization)
    .values({ name: "Acme", slug: "acme", featureKeyPrefix: "ACM" })
    .returning();
  if (!org) throw new Error("no org");
  const [source] = await sys
    .insert(schema.source)
    .values({ organizationId: org.id, kind: "github", name: "acme" })
    .returning();
  if (!source) throw new Error("no source");
  ctx = { db, organizationId: org.id, sourceId: source.id };
});

afterAll(async () => {
  await drop?.();
});

let n = 0;
const snap = (over: Partial<ItemSnapshot> = {}): ItemSnapshot => ({
  kind: "pull_request",
  externalId: `pr-${++n}`,
  sourceVersion: "2026-12-01T10:00:00Z",
  url: "https://github.com/acme/app/pull/1",
  title: "SHP-1 sign-in",
  state: "open",
  rawState: "open",
  attrs: {},
  edges: [],
  ...over,
});

const item = async (id: string) => {
  const [row] = await sys.select().from(schema.evidenceItem).where(eq(schema.evidenceItem.id, id));
  return row;
};
const transitions = (id: string) =>
  sys
    .select()
    .from(schema.evidenceTransition)
    .where(eq(schema.evidenceTransition.evidenceItemId, id))
    .orderBy(schema.evidenceTransition.occurredAt);
const edgesTo = (id: string) =>
  sys.select().from(schema.evidenceEdge).where(eq(schema.evidenceEdge.toItemId, id));

describe("applySnapshot", () => {
  it("inserts a new item and records its first state from when it opened", async () => {
    const opened = new Date("2026-11-30T09:00:00Z");
    const r = await applySnapshot(ctx, { snapshot: snap({ openedAt: opened }) });
    expect(r.outcome).toBe("inserted");
    expect(await item(r.itemId)).toMatchObject({ state: "open", deletedAt: null });
    const t = await transitions(r.itemId);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({
      field: "state",
      oldValue: null,
      newValue: "open",
      occurredAt: opened,
    });
  });

  it("ignores the same version twice and drops an older one", async () => {
    const s = snap({
      sourceVersion: "2026-12-02T00:00:00Z",
      state: "merged",
      landedCommit: "abc1234",
    });
    const { itemId } = await applySnapshot(ctx, { snapshot: s });
    expect((await applySnapshot(ctx, { snapshot: s })).outcome).toBe("unchanged");
    const older = {
      ...s,
      sourceVersion: "2026-12-01T00:00:00Z",
      state: "open",
      landedCommit: undefined,
    };
    expect((await applySnapshot(ctx, { snapshot: older })).outcome).toBe("stale");
    expect(await item(itemId)).toMatchObject({ state: "merged", landedCommit: "abc1234" });
    expect(await transitions(itemId)).toHaveLength(1);
  });

  it("applies a newer version and records each tracked change", async () => {
    const s = snap();
    const { itemId } = await applySnapshot(ctx, { snapshot: s });
    const r = await applySnapshot(ctx, {
      snapshot: {
        ...s,
        sourceVersion: "2026-12-05T00:00:00Z",
        state: "merged",
        title: "SHP-1 sign-in with SSO",
        landedCommit: "def5678",
      },
    });
    expect(r.outcome).toBe("updated");
    const changed = (await transitions(itemId))
      .slice(1)
      .map((t) => [t.field, t.oldValue, t.newValue]);
    expect(changed).toEqual(
      expect.arrayContaining([
        ["state", "open", "merged"],
        ["title", "SHP-1 sign-in", "SHP-1 sign-in with SSO"],
        ["landed_commit", null, "def5678"],
      ]),
    );
  });

  it("keeps the newest version when fetches race", async () => {
    const s = snap();
    const versions = ["2026-12-03T00:00:00Z", "2026-12-09T00:00:00Z", "2026-12-06T00:00:00Z"];
    const results = await Promise.all(
      versions.map((v, i) =>
        applySnapshot(ctx, { snapshot: { ...s, sourceVersion: v, title: `v${i}` } }),
      ),
    );
    const id = results[0]?.itemId as string;
    expect(new Set(results.map((r) => r.itemId)).size).toBe(1);
    expect(await item(id)).toMatchObject({ sourceVersion: "2026-12-09T00:00:00Z", title: "v1" });
  });

  it("resolves an edge whichever item arrives first", async () => {
    const wi = { kind: "work_item" as const, externalId: `wi-${++n}` };
    const pr = await applySnapshot(ctx, {
      snapshot: snap({ edges: [{ kind: "implements", to: wi }] }),
    });
    const target = await applySnapshot(ctx, {
      snapshot: snap({ kind: "work_item", externalId: wi.externalId, state: "in_progress" }),
    });
    expect(await edgesTo(target.itemId)).toMatchObject([
      { fromItemId: pr.itemId, toItemId: target.itemId, kind: "implements" },
    ]);

    // Arriving in the other order gives the same edge.
    const later = await applySnapshot(ctx, {
      snapshot: snap({ edges: [{ kind: "implements", to: wi }] }),
    });
    const edges = await edgesTo(target.itemId);
    expect(edges.map((e) => e.fromItemId).sort()).toEqual([pr.itemId, later.itemId].sort());
  });

  it("drops an edge the newer snapshot no longer declares", async () => {
    const wi = await applySnapshot(ctx, { snapshot: snap({ kind: "work_item", state: "done" }) });
    const [w] = await sys
      .select()
      .from(schema.evidenceItem)
      .where(eq(schema.evidenceItem.id, wi.itemId));
    const s = snap({
      edges: [{ kind: "implements", to: { kind: "work_item", externalId: w?.externalId ?? "" } }],
    });
    await applySnapshot(ctx, { snapshot: s });
    expect(await edgesTo(wi.itemId)).toHaveLength(1);
    await applySnapshot(ctx, {
      snapshot: { ...s, sourceVersion: "2026-12-10T00:00:00Z", edges: [] },
    });
    expect(await edgesTo(wi.itemId)).toHaveLength(0);
  });
});

describe("markGone", () => {
  it("tombstones an item, and a newer snapshot restores it", async () => {
    const s = snap();
    const { itemId } = await applySnapshot(ctx, { snapshot: s });
    const ref = { kind: s.kind, externalId: s.externalId };

    expect((await markGone(ctx, ref)).outcome).toBe("deleted");
    expect((await markGone(ctx, ref)).outcome).toBe("already_deleted");
    expect((await item(itemId))?.deletedAt).toBeInstanceOf(Date);

    const r = await applySnapshot(ctx, {
      snapshot: { ...s, sourceVersion: "2026-12-11T00:00:00Z" },
    });
    expect(r.outcome).toBe("restored");
    expect((await item(itemId))?.deletedAt).toBeNull();
    expect((await transitions(itemId)).map((t) => [t.field, t.newValue])).toEqual([
      ["state", "open"],
      ["deleted", "true"],
      ["deleted", null],
    ]);
  });

  it("does nothing for an item it never saw", async () => {
    expect(await markGone(ctx, { kind: "work_item", externalId: "never" })).toEqual({
      outcome: "unknown",
      itemId: null,
    });
  });
});
