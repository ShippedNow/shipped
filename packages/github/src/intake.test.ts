import { type Db, schema } from "@shipped/db";
import { eq } from "@shipped/db/orm";
import { createTestDatabase } from "@shipped/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { recordDelivery } from "./intake";

let db: Db;
let sys: Db;
let drop: () => Promise<void>;
let organizationId: string;
let n = 0;

const deliver = (eventType: string, payload: unknown, deliveryId = `d-${++n}`) =>
  recordDelivery(db, { organizationId, deliveryId, eventType, headers: {}, payload });

const scopesOf = (sourceId: string) =>
  sys.select().from(schema.sourceScope).where(eq(schema.sourceScope.sourceId, sourceId));

beforeAll(async () => {
  ({ db, sys, drop } = await createTestDatabase());
  const [org] = await sys
    .insert(schema.organization)
    .values({ name: "Acme", slug: "acme", featureKeyPrefix: "ACM" })
    .returning();
  if (!org) throw new Error("no org");
  organizationId = org.id;
});

afterAll(async () => {
  await drop?.();
});

describe("recordDelivery", () => {
  it("records an installation with its repositories", async () => {
    const r = await deliver("installation", {
      action: "created",
      installation: { id: 501, account: { login: "ShippedNow", type: "Organization" } },
      repositories: [{ id: 9001, full_name: "ShippedNow/shipped" }],
    });
    expect(r.stored).toBe(true);
    if (!r.stored) return;
    const [source] = await sys.select().from(schema.source).where(eq(schema.source.id, r.sourceId));
    expect(source).toMatchObject({ kind: "github", name: "ShippedNow", status: "active" });
    expect(source?.config).toMatchObject({ installationId: 501, accountType: "Organization" });
    const scopes = await scopesOf(r.sourceId);
    expect(scopes).toHaveLength(1);
    expect(scopes[0]).toMatchObject({ kind: "repo", externalId: "9001", hookStatus: "healthy" });
    const repos = await sys.select().from(schema.repo);
    expect(repos[0]).toMatchObject({
      name: "ShippedNow/shipped",
      url: "https://github.com/ShippedNow/shipped",
    });
  });

  it("keeps a redelivered delivery once", async () => {
    const payload = {
      action: "opened",
      installation: { id: 501 },
      repository: { id: 9001, full_name: "ShippedNow/shipped" },
    };
    const first = await deliver("pull_request", payload, "same");
    const again = await deliver("pull_request", payload, "same");
    expect(first).toMatchObject({ stored: true, duplicate: false });
    expect(again).toMatchObject({ stored: true, duplicate: true });
    const rows = await sys
      .select()
      .from(schema.rawDelivery)
      .where(eq(schema.rawDelivery.deliveryId, "same"));
    expect(rows).toHaveLength(1);
  });

  it("adds and disables repositories as the installation changes", async () => {
    const r = await deliver("installation_repositories", {
      action: "added",
      installation: { id: 501, account: { login: "ShippedNow", type: "Organization" } },
      repositories_added: [{ id: 9002, full_name: "ShippedNow/site" }],
      repositories_removed: [{ id: 9001, full_name: "ShippedNow/shipped" }],
    });
    if (!r.stored) throw new Error("not stored");
    const scopes = await scopesOf(r.sourceId);
    expect(Object.fromEntries(scopes.map((s) => [s.externalId, s.hookStatus]))).toEqual({
      "9001": "disabled",
      "9002": "healthy",
    });
    expect(await sys.select().from(schema.source)).toHaveLength(1);
  });

  it("follows a rename by repository ID", async () => {
    await deliver("repository", {
      action: "renamed",
      installation: { id: 501 },
      repository: { id: 9002, full_name: "ShippedNow/www", default_branch: "trunk" },
    });
    const [repo] = await sys.select().from(schema.repo).where(eq(schema.repo.externalId, "9002"));
    expect(repo).toMatchObject({ name: "ShippedNow/www", mainlineBranch: "trunk" });
  });

  it("pauses the source when the app is uninstalled", async () => {
    const r = await deliver("installation", {
      action: "deleted",
      installation: { id: 501, account: { login: "ShippedNow" } },
    });
    if (!r.stored) throw new Error("not stored");
    const [source] = await sys.select().from(schema.source).where(eq(schema.source.id, r.sourceId));
    expect(source?.status).toBe("paused");
  });

  it("gives a delivery from an unseen installation a source of its own", async () => {
    const r = await deliver("push", {
      installation: { id: 777 },
      repository: { id: 1, full_name: "x/y" },
    });
    expect(r.stored).toBe(true);
    expect(await sys.select().from(schema.source)).toHaveLength(2);
  });

  it("skips a delivery with no installation", async () => {
    expect(await deliver("meta", { hook_id: 1 })).toEqual({
      stored: false,
      reason: "no_installation",
    });
  });
});
