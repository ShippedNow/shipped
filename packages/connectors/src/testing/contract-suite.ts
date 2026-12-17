import { describe, expect, it } from "vitest";
import {
  type Connector,
  type ItemRef,
  itemSnapshotSchema,
  type Scope,
  type WebhookRequest,
} from "../contract";

// The shared contract suite. Every connector runs it against its own recorded fixtures, so each
// source is held to the same rules: refs-only webhooks, validated snapshots, 404 as gone, and
// enumerate that resumes from a cursor.

export interface ContractCases {
  /** Builds a fresh connector wired to replayed fixtures. Called once per test. */
  connector: () => Connector;
  /** Items that exist, with what each snapshot should report. */
  snapshots: { ref: ItemRef; expect?: { state?: string; landedCommit?: string } }[];
  /** An item the source answers 404 for. */
  gone: ItemRef;
  webhooks: {
    /** A genuine delivery and the refs it should yield. */
    valid: { request: WebhookRequest; refs: ItemRef[] };
    /** Deliveries that must be refused: bad signature, missing secret, malformed body. */
    rejected: { name: string; request: WebhookRequest }[];
  };
  /** A scope whose enumerate spans more than one page. */
  enumerate: { scope: Scope; since: Date; refs: ItemRef[] };
}

const sameRef = (r: ItemRef) => ({ kind: r.kind, externalId: r.externalId });

export function describeConnectorContract(name: string, cases: ContractCases): void {
  describe(`${name} connector contract`, () => {
    describe("snapshot", () => {
      it.each(cases.snapshots.map((c) => [`${c.ref.kind} ${c.ref.externalId}`, c] as const))(
        "returns a valid snapshot for %s",
        async (_label, c) => {
          const result = await cases.connector().snapshot(c.ref);
          expect(result.found).toBe(true);
          if (!result.found) return;
          // Throws with the exact field when a connector returns a malformed snapshot.
          const snap = itemSnapshotSchema.parse(result.snapshot);
          expect(sameRef(snap)).toEqual(sameRef(c.ref));
          if (c.expect?.state) expect(snap.state).toBe(c.expect.state);
          if (c.expect?.landedCommit) expect(snap.landedCommit).toBe(c.expect.landedCommit);
        },
      );

      it("treats a 404 as gone, not as an error", async () => {
        await expect(cases.connector().snapshot(cases.gone)).resolves.toEqual({ found: false });
      });
    });

    describe("handleWebhook", () => {
      it("accepts a genuine delivery and returns refs only", async () => {
        const result = await cases.connector().handleWebhook(cases.webhooks.valid.request);
        expect(result.accepted).toBe(true);
        if (!result.accepted) return;
        expect(result.deliveryId).not.toBe("");
        expect(result.refs.map(sameRef)).toEqual(cases.webhooks.valid.refs.map(sameRef));
      });

      it.each(cases.webhooks.rejected.map((r) => [r.name, r] as const))(
        "refuses a delivery with %s, without throwing",
        async (_label, r) => {
          const result = await cases.connector().handleWebhook(r.request);
          expect(result.accepted).toBe(false);
        },
      );
    });

    describe("enumerate", () => {
      const collect = async (cursor?: string | null) => {
        const pages: { refs: ItemRef[]; cursor: string | null }[] = [];
        for await (const page of cases
          .connector()
          .enumerate(cases.enumerate.scope, cases.enumerate.since, cursor))
          pages.push(page);
        return pages;
      };

      it("yields every changed item across pages, ending with a null cursor", async () => {
        const pages = await collect();
        expect(pages.length).toBeGreaterThan(1);
        expect(pages.at(-1)?.cursor).toBeNull();
        expect(pages.flatMap((p) => p.refs).map(sameRef)).toEqual(
          cases.enumerate.refs.map(sameRef),
        );
      });

      it("resumes from a saved cursor without repeating earlier pages", async () => {
        const all = await collect();
        const [first, ...rest] = all;
        if (!first) throw new Error("no pages");
        const resumed = await collect(first.cursor);
        expect(resumed.flatMap((p) => p.refs).map(sameRef)).toEqual(
          rest.flatMap((p) => p.refs).map(sameRef),
        );
      });
    });
  });
}
