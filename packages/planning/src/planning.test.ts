import { asSystem, type Db, schema } from "@shipped/db";
import { eq } from "@shipped/db/orm";
import { createTestDatabase } from "@shipped/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addDependency,
  completeOnboarding,
  createFeature,
  createGoal,
  createInitiative,
  createOrganization,
  createProductGroup,
  createRelease,
  findFeatureKeys,
  findMembershipBySlug,
  getFeatureByKey,
  getHistory,
  getOrganization,
  isOnboarded,
  labelsFor,
  listDependencies,
  listFeatures,
  listInitiativeGoalIds,
  type PlanningContext,
  PlanningError,
  prefixFromName,
  removeDependency,
  settingsOf,
  updateFeature,
  updateGoal,
  updateInitiative,
  updateOrganization,
  updateProductGroup,
  updateRelease,
} from "./index";

let db: Db;
let drop: () => Promise<void>;
let admin: PlanningContext;
let member: PlanningContext;

async function addUser(name: string, role: string): Promise<string> {
  const [u] = await db
    .insert(schema.user)
    .values({ name, email: `${name.toLowerCase()}@example.test`, role })
    .returning({ id: schema.user.id });
  if (!u) throw new Error("no user");
  return u.id;
}

async function fails(p: Promise<unknown>, code: PlanningError["code"], field?: string) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(PlanningError);
  const pe = err as PlanningError;
  expect(pe.code).toBe(code);
  if (field) expect(Object.keys(pe.fieldErrors)).toContain(field);
  return pe;
}

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  // organizationId is filled in once the organization exists (first test).
  admin = {
    db,
    organizationId: "",
    client: "web",
    actor: { userId: await addUser("Ada", "admin"), name: "Ada", role: "admin" },
  };
  member = {
    db,
    organizationId: "",
    client: "mcp",
    actor: { userId: await addUser("Ben", "user"), name: "Ben", role: "member" },
  };
});

afterAll(async () => {
  await drop?.();
});

describe("organization", () => {
  it("is created with a valid prefix and slug, making its creator an admin", async () => {
    const actor = { db, client: "web" as const, actor: admin.actor };
    await fails(
      createOrganization(actor, { name: "Acme", featureKeyPrefix: "1X" }),
      "invalid",
      "featureKeyPrefix",
    );
    await fails(
      createOrganization(actor, { name: "Acme", slug: "sign-in", featureKeyPrefix: "ACM" }),
      "invalid",
      "slug",
    );
    const org = await createOrganization(actor, { name: "Acme Corp", featureKeyPrefix: "acm" });
    expect(org.featureKeyPrefix).toBe("ACM");
    expect(org.slug).toBe("acme-corp");
    admin.organizationId = org.id;
    member.organizationId = org.id;
    await asSystem(db, (tx) =>
      tx
        .insert(schema.member)
        .values({ organizationId: org.id, userId: member.actor.userId, role: "member" }),
    );
    expect(await findMembershipBySlug(db, "acme-corp", admin.actor.userId)).toMatchObject({
      role: "admin",
    });
    // A second organization with the same name gets the next free slug, and without a prefix
    // one is made from the name.
    const again = await createOrganization(actor, { name: "Acme Corp" });
    expect(again.slug).toBe("acme-corp-2");
    expect(again.featureKeyPrefix).toBe("ACM");
    await fails(
      createOrganization(actor, { name: "X", slug: "acme-corp", featureKeyPrefix: "XX" }),
      "invalid",
      "slug",
    );
  });

  it("makes a key prefix from the name", () => {
    expect(prefixFromName("Palouse")).toBe("PAL");
    expect(prefixFromName("1st Plate")).toBe("STP");
    expect(prefixFromName("Café Q")).toBe("CAF");
    expect(prefixFromName("42")).toBe("ORG");
    expect(prefixFromName("X")).toBe("ORG");
  });

  it("only admins change organization settings", async () => {
    const org = await getOrganization(admin);
    await fails(updateOrganization(member, { version: org.version, name: "Nope" }), "forbidden");
  });

  it("lets the prefix change only before any key is issued", async () => {
    const org = await getOrganization(admin);
    const changed = await updateOrganization(admin, {
      version: org.version,
      featureKeyPrefix: "SHP",
    });
    expect(changed.featureKeyPrefix).toBe("SHP");
    await fails(updateOrganization(admin, { version: org.version, name: "Stale" }), "conflict");
  });

  it("lets an admin rename goals, both forms or neither", async () => {
    let org = await getOrganization(admin);
    expect(labelsFor(org)).toEqual({ goal: "Goal", goals: "Goals" });
    await fails(
      updateOrganization(admin, { version: org.version, goalLabel: "Objective" }),
      "invalid",
      "goalLabelPlural",
    );
    await fails(
      updateOrganization(member, {
        version: org.version,
        goalLabel: "Objective",
        goalLabelPlural: "Objectives",
      }),
      "forbidden",
    );
    org = await updateOrganization(admin, {
      version: org.version,
      goalLabel: " Objective ",
      goalLabelPlural: "Objectives",
    });
    expect(labelsFor(org)).toEqual({ goal: "Objective", goals: "Objectives" });
    // A save that leaves the labels out keeps them.
    org = await updateOrganization(admin, { version: org.version, name: "Acme" });
    expect(labelsFor(org).goals).toBe("Objectives");
    org = await updateOrganization(admin, {
      version: org.version,
      goalLabel: "",
      goalLabelPlural: "",
    });
    expect(labelsFor(org)).toEqual({ goal: "Goal", goals: "Goals" });
    expect(settingsOf(org).labels).toBeUndefined();
  });

  it("records the end of the first-run steps once, admin only", async () => {
    expect(isOnboarded(await getOrganization(admin))).toBe(false);
    await fails(completeOnboarding(member), "forbidden");
    await completeOnboarding(admin);
    await completeOnboarding(admin);
    const org = await getOrganization(admin);
    expect(isOnboarded(org)).toBe(true);
    expect(org.name).toBe("Acme");
  });
});

let platform: string;
let mobile: string;

describe("product groups", () => {
  it("are created by admins, with unique upper-case keys", async () => {
    await fails(createProductGroup(member, { key: "PLAT", name: "Platform" }), "forbidden");
    platform = (await createProductGroup(admin, { key: "plat", name: "Platform" })).id;
    mobile = (await createProductGroup(admin, { key: "MOB", name: "Mobile" })).id;
    await fails(createProductGroup(admin, { key: "PLAT", name: "Again" }), "invalid", "key");
    await fails(createProductGroup(admin, { key: "P", name: "Short" }), "invalid", "key");
  });
});

describe("features", () => {
  let release: string;

  it("get sequential opaque keys, even when created at the same time", async () => {
    const first = await createFeature(member, {
      title: "Sign in with SSO",
      productGroupId: platform,
    });
    expect(first.key).toBe("SHP-1");
    const many = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        createFeature(member, { title: `F${i}`, productGroupId: mobile }),
      ),
    );
    const keys = new Set(many.map((f) => f.key));
    expect(keys.size).toBe(8);
    for (let n = 2; n <= 9; n++) expect(keys.has(`SHP-${n}`)).toBe(true);
  });

  it("fixes the prefix once keys exist", async () => {
    const org = await getOrganization(admin);
    await fails(
      updateOrganization(admin, { version: org.version, featureKeyPrefix: "NEW" }),
      "invalid",
      "featureKeyPrefix",
    );
  });

  it("validate their fields", async () => {
    await fails(
      createFeature(member, { title: "  ", productGroupId: platform }),
      "invalid",
      "title",
    );
    await fails(createFeature(member, { title: "X" }), "invalid", "productGroupId");
    await fails(
      createFeature(member, { title: "X", productGroupId: platform, targetDate: "2026-02-30" }),
      "invalid",
      "targetDate",
    );
    await fails(
      createFeature(member, { title: "X", productGroupId: "0190a0a0-0000-7000-8000-000000000000" }),
      "invalid",
      "productGroupId",
    );
  });

  it("only take a release from their own product group", async () => {
    release = (
      await createRelease(member, {
        name: "2027.1",
        productGroupId: platform,
        targetDate: "2027-01-31",
      })
    ).id;
    await fails(
      createFeature(member, { title: "X", productGroupId: mobile, releaseId: release }),
      "invalid",
      "releaseId",
    );
    const f = await createFeature(member, {
      title: "Audit export",
      productGroupId: platform,
      releaseId: release,
    });
    // Moving the feature to another group while keeping the release is refused.
    await fails(
      updateFeature(member, { id: f.id, version: f.version, productGroupId: mobile }),
      "invalid",
      "releaseId",
    );
    const moved = await updateFeature(member, {
      id: f.id,
      version: f.version,
      productGroupId: mobile,
      releaseId: "",
    });
    expect(moved.releaseId).toBeNull();
    expect(moved.version).toBe(f.version + 1);
  });

  it("refuse a stale edit and record each change with who made it", async () => {
    const f = await getFeatureByKey(admin, "shp-1");
    if (!f) throw new Error("missing");
    const updated = await updateFeature(admin, {
      id: f.id,
      version: f.version,
      title: "Sign in with Entra",
    });
    await fails(
      updateFeature(member, { id: f.id, version: f.version, title: "Lost update" }),
      "conflict",
    );
    const archived = await updateFeature(member, {
      id: f.id,
      version: updated.version,
      archived: true,
    });
    expect(archived.archivedAt).toBeInstanceOf(Date);
    expect((await listFeatures(admin)).some((x) => x.id === f.id)).toBe(false);
    expect((await listFeatures(admin, { includeArchived: true })).some((x) => x.id === f.id)).toBe(
      true,
    );

    const history = await getHistory(admin, "feature", f.id);
    expect(history.map((h) => h.action)).toEqual(["archive", "update", "create"]);
    expect(history[1]).toMatchObject({
      actorName: "Ada",
      client: "web",
      before: { title: "Sign in with SSO" },
      after: { title: "Sign in with Entra" },
    });
    expect(history[0]).toMatchObject({ actorName: "Ben", client: "mcp" });
  });

  it("make no history entry when nothing changed", async () => {
    const f = await getFeatureByKey(admin, "SHP-2");
    if (!f) throw new Error("missing");
    const same = await updateFeature(member, { id: f.id, version: f.version, title: f.title });
    expect(same.version).toBe(f.version);
    expect(await getHistory(admin, "feature", f.id)).toHaveLength(1);
  });

  it("are found by alias", async () => {
    const f = await getFeatureByKey(admin, "SHP-3");
    if (!f) throw new Error("missing");
    await asSystem(db, (tx) =>
      tx
        .insert(schema.featureKeyAlias)
        .values({ organizationId: f.organizationId, alias: "APP-123", featureId: f.id }),
    );
    expect((await getFeatureByKey(admin, "app-123"))?.id).toBe(f.id);
  });

  it("keep a release in its group while it has features", async () => {
    const r = await createRelease(member, { name: "2027.2", productGroupId: platform });
    await createFeature(member, { title: "Y", productGroupId: platform, releaseId: r.id });
    await fails(
      updateRelease(member, { id: r.id, version: r.version, productGroupId: mobile }),
      "invalid",
      "productGroupId",
    );
  });

  it("block archiving their product group", async () => {
    const g = await asSystem(db, (tx) =>
      tx.select().from(schema.productGroup).where(eq(schema.productGroup.id, mobile)),
    );
    await fails(
      updateProductGroup(admin, { id: mobile, version: g[0]?.version, archived: true }),
      "invalid",
      "archived",
    );
  });
});

describe("initiatives and goals", () => {
  it("issue initiative keys and keep dates in order", async () => {
    await fails(
      createInitiative(member, { title: "Q1", targetStart: "2027-03-01", targetEnd: "2027-01-01" }),
      "invalid",
      "targetEnd",
    );
    const company = await createGoal(member, {
      title: "Win the enterprise market",
      timeFrame: "FY27",
    });
    const groupGoal = await createGoal(member, {
      title: "Faster sign-in",
      productGroupId: platform,
      parentGoalId: company.id,
    });
    const ini = await createInitiative(member, {
      title: "Enterprise identity",
      leadGroupId: platform,
      targetStart: "2027-01-01",
      goalIds: [company.id, groupGoal.id],
    });
    expect(ini.key).toBe("SHP-I1");
    expect((await listInitiativeGoalIds(admin, ini.id)).sort()).toEqual(
      [company.id, groupGoal.id].sort(),
    );

    await fails(
      updateInitiative(member, { id: ini.id, version: ini.version, targetEnd: "2026-12-01" }),
      "invalid",
      "targetEnd",
    );
    const changed = await updateInitiative(member, {
      id: ini.id,
      version: ini.version,
      goalIds: [company.id],
    });
    expect(await listInitiativeGoalIds(admin, ini.id)).toEqual([company.id]);
    const [last] = await getHistory(admin, "initiative", ini.id);
    expect(last?.after).toEqual({ goalIds: [company.id] });
    expect(changed.version).toBe(ini.version + 1);
  });

  it("refuse a goal loop", async () => {
    const a = await createGoal(member, { title: "A" });
    const b = await createGoal(member, { title: "B", parentGoalId: a.id });
    const c = await createGoal(member, { title: "C", parentGoalId: b.id });
    await fails(
      updateGoal(member, { id: a.id, version: a.version, parentGoalId: c.id }),
      "invalid",
      "parentGoalId",
    );
    await fails(
      updateGoal(member, { id: a.id, version: a.version, parentGoalId: a.id }),
      "invalid",
      "parentGoalId",
    );
  });
});

describe("dependencies", () => {
  it("refuse self links, repeats and blocking loops, and can be removed", async () => {
    const [a, b, c] = await Promise.all(
      ["Dep A", "Dep B", "Dep C"].map((title) =>
        createFeature(member, { title, productGroupId: platform }),
      ),
    );
    if (!a || !b || !c) throw new Error("missing");
    await fails(
      addDependency(member, { featureId: a.id, direction: "blocks", otherKey: a.key }),
      "invalid",
      "otherKey",
    );
    await addDependency(member, { featureId: a.id, direction: "blocks", otherKey: b.key });
    await addDependency(member, {
      featureId: b.id,
      direction: "blocks",
      otherKey: c.key.toLowerCase(),
    });
    await fails(
      addDependency(member, { featureId: a.id, direction: "blocks", otherKey: b.key }),
      "invalid",
      "otherKey",
    );
    // c blocked_by... c blocks a would close a -> b -> c -> a.
    await fails(
      addDependency(member, { featureId: c.id, direction: "blocks", otherKey: a.key }),
      "invalid",
      "otherKey",
    );
    await fails(
      addDependency(member, { featureId: a.id, direction: "blocked_by", otherKey: c.key }),
      "invalid",
      "otherKey",
    );

    await addDependency(member, {
      featureId: a.id,
      direction: "relates",
      otherKey: c.key,
      note: "Shared UI",
    });
    await fails(
      addDependency(member, { featureId: c.id, direction: "relates", otherKey: a.key }),
      "invalid",
      "otherKey",
    );

    const fromB = await listDependencies(admin, b.id);
    expect(fromB.map((d) => `${d.direction}:${d.other.key}`).sort()).toEqual([
      `blocked_by:${a.key}`,
      `blocks:${c.key}`,
    ]);

    const ab = fromB.find((d) => d.direction === "blocked_by");
    await removeDependency(member, { featureId: b.id, dependencyId: ab?.id });
    expect(await listDependencies(admin, b.id)).toHaveLength(1);
    // With a -> b gone, c may now block a.
    await addDependency(member, { featureId: c.id, direction: "blocks", otherKey: a.key });
    expect((await getHistory(admin, "feature", b.id)).map((h) => h.action)).toEqual([
      "unlink",
      "link",
      "create",
    ]);
  });
});

describe("findFeatureKeys", () => {
  it("finds keys in branch names and titles, without partial matches", () => {
    expect(findFeatureKeys("SHP", "feature/shp-142-sso and SHP-7: fix")).toEqual([
      "SHP-142",
      "SHP-7",
    ]);
    expect(findFeatureKeys("SHP", "XSHP-1 SHP-12345678 SHP-I3 SHP-")).toEqual([]);
  });
});
