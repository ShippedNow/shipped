import { createHmac } from "node:crypto";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RateLimitedError } from "../contract";
import { describeConnectorContract, loadFixtures, replayFetch, scrub } from "../testing";
import { exampleConnector } from "./connector";

const fixtures = loadFixtures(join(import.meta.dirname, "fixtures"));
const secret = "test-secret";
const make = () => exampleConnector({ fetch: replayFetch(fixtures).fetch, webhookSecret: secret });

const signed = (body: string, key = secret) => ({
  headers: {
    "x-tracker-signature": `sha256=${createHmac("sha256", key).update(body).digest("hex")}`,
  },
  body,
});
const delivery = JSON.stringify({
  delivery: "d-1",
  event: "item.updated",
  item: { id: 101, type: "task" },
});

describeConnectorContract("example", {
  connector: make,
  snapshots: [
    { ref: { kind: "work_item", externalId: "101" }, expect: { state: "in_progress" } },
    {
      ref: { kind: "pull_request", externalId: "202" },
      expect: { state: "merged", landedCommit: "a1b2c3d4e5f6" },
    },
  ],
  gone: { kind: "work_item", externalId: "999" },
  webhooks: {
    valid: { request: signed(delivery), refs: [{ kind: "work_item", externalId: "101" }] },
    rejected: [
      { name: "a signature made with the wrong secret", request: signed(delivery, "wrong") },
      { name: "no signature", request: { headers: {}, body: delivery } },
      { name: "a body that is not JSON", request: signed("not json") },
    ],
  },
  enumerate: {
    scope: { externalId: "proj-1", kind: "project", name: "Project 1" },
    since: new Date("2026-12-01T00:00:00Z"),
    refs: [
      { kind: "work_item", externalId: "101" },
      { kind: "pull_request", externalId: "202" },
      { kind: "work_item", externalId: "303" },
    ],
  },
});

describe("kit helpers", () => {
  it("replayFetch names a request that has no fixture", async () => {
    const { fetch } = replayFetch([]);
    await expect(fetch("https://tracker.example.test/nope")).rejects.toThrow(
      "No recorded fixture for GET https://tracker.example.test/nope",
    );
  });

  it("a rate-limited answer becomes RateLimitedError with the Retry-After wait", async () => {
    const connector = exampleConnector({
      webhookSecret: secret,
      fetch: replayFetch([
        {
          request: { method: "GET", url: "https://tracker.example.test/items/5" },
          response: { status: 429, headers: { "retry-after": "30" }, body: {} },
        },
      ]).fetch,
    });
    const err = await connector.snapshot({ kind: "work_item", externalId: "5" }).catch((e) => e);
    expect(err).toBeInstanceOf(RateLimitedError);
    expect(err.retryAfterMs).toBe(30_000);
  });

  it("scrub removes secrets at any depth before a fixture is written", () => {
    expect(scrub({ id: 1, token: "ghs_x", nested: [{ client_secret: "s", ok: true }] })).toEqual({
      id: 1,
      token: "[scrubbed]",
      nested: [{ client_secret: "[scrubbed]", ok: true }],
    });
  });

  it("parseSnapshot rejects a malformed snapshot at the boundary", async () => {
    const { parseSnapshot } = await import("../contract");
    expect(() => parseSnapshot({ kind: "work_item", externalId: "" })).toThrow();
  });
});
