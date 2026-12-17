import { createHmac, timingSafeEqual } from "node:crypto";
import {
  type Connector,
  type EnumeratePage,
  type ItemRef,
  parseSnapshot,
  RateLimitedError,
  type SnapshotResult,
  type WebhookResult,
} from "../contract";

// An example connector for a made-up tracker API. It exists to test the kit and to show the
// shape a real connector (GitHub, ADO) follows: fetch injected, refs-only webhooks, snapshots
// validated at the boundary, 404 as gone, Retry-After honoured, cursor-paged enumerate.

const BASE = "https://tracker.example.test";

type Item = {
  id: number;
  type: "task" | "pr";
  title: string;
  status: string;
  rev: number;
  scope: string;
  parent?: number;
  implements?: number;
  merge_sha?: string;
  created?: string;
  closed?: string;
};

const kindOf = (t: Item["type"]) => (t === "pr" ? "pull_request" : "work_item");
const STATES: Record<string, string> = {
  Todo: "proposed",
  Doing: "in_progress",
  Done: "done",
  Open: "open",
  Merged: "merged",
  Closed: "closed",
};

export function exampleConnector(opts: { fetch: typeof fetch; webhookSecret: string }): Connector {
  async function get<T>(path: string): Promise<T | null> {
    const res = await opts.fetch(`${BASE}${path}`);
    if (res.status === 404) return null;
    if (res.status === 429)
      throw new RateLimitedError(Number(res.headers.get("retry-after") ?? "60") * 1000);
    if (!res.ok) throw new Error(`Tracker answered ${res.status} for ${path}`);
    return (await res.json()) as T;
  }

  return {
    kind: "example",
    async check() {
      return { ok: true, message: "Connected." };
    },
    async *discover() {
      yield { externalId: "proj-1", kind: "project", name: "Project 1" };
    },
    async provision() {
      return { outcome: "not_needed", message: "The example source has no subscriptions." };
    },
    async health() {
      return { status: "healthy", message: "No failed deliveries." };
    },

    async handleWebhook(req): Promise<WebhookResult> {
      const sig = req.headers["x-tracker-signature"] ?? "";
      const want = `sha256=${createHmac("sha256", opts.webhookSecret).update(req.body).digest("hex")}`;
      if (sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want)))
        return { accepted: false, reason: "Signature does not match." };
      let payload: { delivery?: string; event?: string; item?: { id: number; type: Item["type"] } };
      try {
        payload = JSON.parse(req.body);
      } catch {
        return { accepted: false, reason: "Body is not JSON." };
      }
      if (!payload.delivery || !payload.event)
        return { accepted: false, reason: "Delivery ID or event missing." };
      const refs: ItemRef[] = payload.item
        ? [{ kind: kindOf(payload.item.type), externalId: String(payload.item.id) }]
        : [];
      return { accepted: true, deliveryId: payload.delivery, eventType: payload.event, refs };
    },

    async *enumerate(scope, since, cursor): AsyncIterable<EnumeratePage> {
      let page = cursor ?? undefined;
      do {
        const q = new URLSearchParams({ since: since.toISOString() });
        if (page) q.set("page", page);
        const body = await get<{ items: Pick<Item, "id" | "type">[]; next: string | null }>(
          `/scopes/${scope.externalId}/changes?${q}`,
        );
        if (!body) return;
        yield {
          refs: body.items.map((i) => ({
            kind: kindOf(i.type),
            externalId: String(i.id),
            scopeExternalId: scope.externalId,
          })),
          cursor: body.next,
        };
        page = body.next ?? undefined;
      } while (page);
    },

    async snapshot(ref): Promise<SnapshotResult> {
      const item = await get<Item>(`/items/${ref.externalId}`);
      if (!item) return { found: false };
      const edges = [];
      if (item.parent)
        edges.push({
          kind: "child_of" as const,
          to: { kind: "work_item" as const, externalId: String(item.parent) },
        });
      if (item.implements)
        edges.push({
          kind: "implements" as const,
          to: { kind: "work_item" as const, externalId: String(item.implements) },
        });
      return {
        found: true,
        snapshot: parseSnapshot({
          kind: kindOf(item.type),
          externalId: String(item.id),
          scopeExternalId: item.scope,
          // Zero-padded so it sorts as text.
          sourceVersion: String(item.rev).padStart(10, "0"),
          url: `${BASE}/items/${item.id}`,
          title: item.title,
          state: STATES[item.status] ?? "unknown",
          rawState: item.status,
          landedCommit: item.merge_sha,
          openedAt: item.created ? new Date(item.created) : undefined,
          closedAt: item.closed ? new Date(item.closed) : undefined,
          attrs: {},
          edges,
        }),
      };
    },

    async contains(deployed, landed) {
      return deployed.sha === landed.sha;
    },
  };
}
