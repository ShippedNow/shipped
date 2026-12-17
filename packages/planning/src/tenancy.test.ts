import { asSystem, type Db, schema, sql, withOrg } from "@shipped/db";
import { createTestDatabase } from "@shipped/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createFeature,
  createGoal,
  createInitiative,
  createOrganization,
  createProductGroup,
  findMembershipBySlug,
  getFeatureByKey,
  getHistory,
  listFeatures,
  listGoals,
  listInitiatives,
  listMembers,
  listMemberships,
  listPeople,
  listProductGroups,
  type PlanningContext,
  PlanningError,
  removeMember,
  setMemberRole,
  updateFeature,
} from "./index";

// Two organizations on one database must never see or touch each other's rows, whether the code
// filters correctly or not. These tests run as an ordinary role, so row-level security applies.

let db: Db;
let drop: () => Promise<void>;
let acme: PlanningContext;
let globex: PlanningContext;
let acmeGroup: string;
let acmeFeature: { id: string; key: string };

async function addUser(name: string): Promise<string> {
  const [u] = await db
    .insert(schema.user)
    .values({ name, email: `${name.toLowerCase()}@example.test` })
    .returning({ id: schema.user.id });
  if (!u) throw new Error("no user");
  return u.id;
}

async function orgFor(name: string, prefix: string): Promise<PlanningContext> {
  const userId = await addUser(`${name}Admin`);
  const actor = { userId, name: `${name} Admin`, role: "admin" as const };
  const org = await createOrganization(
    { db, client: "web", actor },
    { name, featureKeyPrefix: prefix },
  );
  return { db, organizationId: org.id, client: "web", actor };
}

async function code(p: Promise<unknown>): Promise<string | undefined> {
  const err = await p.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (err instanceof PlanningError) return err.code;
  if (err && typeof err === "object" && "cause" in err) {
    const cause = (err as { cause?: { code?: string } }).cause;
    if (cause?.code) return cause.code;
  }
  return err ? String(err) : undefined;
}

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  acme = await orgFor("Acme", "SHP");
  globex = await orgFor("Globex", "SHP");
  acmeGroup = (await createProductGroup(acme, { key: "PLAT", name: "Platform" })).id;
  const f = await createFeature(acme, { title: "Secret plan", productGroupId: acmeGroup });
  acmeFeature = { id: f.id, key: f.key };
  const goal = await createGoal(acme, { title: "Win" });
  await createInitiative(acme, { title: "Big push", goalIds: [goal.id] });
});

afterAll(async () => drop?.());

describe("reads stay inside the organization", () => {
  it("lists nothing from another organization", async () => {
    expect(await listFeatures(globex, { includeArchived: true })).toEqual([]);
    expect(await listProductGroups(globex, { includeArchived: true })).toEqual([]);
    expect(await listGoals(globex, { includeArchived: true })).toEqual([]);
    expect(await listInitiatives(globex, { includeArchived: true })).toEqual([]);
    expect(await getHistory(globex, "feature", acmeFeature.id)).toEqual([]);
  });

  it("keys are per organization, so the same key means different features", async () => {
    expect(acmeFeature.key).toBe("SHP-1");
    expect(await getFeatureByKey(globex, "SHP-1")).toBeNull();
    const gGroup = await createProductGroup(globex, { key: "PLAT", name: "Platform" });
    const g = await createFeature(globex, { title: "Their own", productGroupId: gGroup.id });
    expect(g.key).toBe("SHP-1");
    expect((await getFeatureByKey(acme, "SHP-1"))?.title).toBe("Secret plan");
    expect((await getFeatureByKey(globex, "SHP-1"))?.title).toBe("Their own");
  });

  it("people pickers show members only", async () => {
    const people = await listPeople(globex);
    expect(people.map((p) => p.name)).toEqual(["GlobexAdmin"]);
  });
});

describe("writes stay inside the organization", () => {
  it("cannot reference another organization's rows", async () => {
    expect(await code(createFeature(globex, { title: "Steal", productGroupId: acmeGroup }))).toBe(
      "invalid",
    );
    expect(
      await code(
        createFeature(globex, {
          title: "Owner from elsewhere",
          productGroupId: (await listProductGroups(globex))[0]?.id,
          ownerId: acme.actor.userId,
        }),
      ),
    ).toBe("invalid");
  });

  it("cannot edit another organization's feature by id", async () => {
    expect(
      await code(updateFeature(globex, { id: acmeFeature.id, version: 1, title: "Mine now" })),
    ).toBe("not_found");
    expect((await getFeatureByKey(acme, "SHP-1"))?.title).toBe("Secret plan");
  });
});

describe("row-level security is the backstop", () => {
  it("a query outside any organization sees no tenant rows", async () => {
    expect(await db.select().from(schema.feature)).toEqual([]);
    expect(await db.select().from(schema.organization)).toEqual([]);
  });

  it("a query that forgets its filter still sees only its organization", async () => {
    const rows = await withOrg(globex, (tx) => tx.select().from(schema.feature));
    expect(rows.map((r) => r.title)).toEqual(["Their own"]);
  });

  it("refuses to write a row into another organization", async () => {
    const result = await code(
      withOrg(globex, (tx) =>
        tx.insert(schema.productGroup).values({
          organizationId: acme.organizationId,
          key: "SNEAK",
          name: "Sneaky",
        }),
      ),
    );
    expect(result).toBe("42501");
  });

  it("refuses to update another organization's rows, silently matching none", async () => {
    await withOrg(globex, (tx) => tx.update(schema.feature).set({ title: "Overwritten" }));
    expect((await getFeatureByKey(acme, "SHP-1"))?.title).toBe("Secret plan");
  });
});

describe("membership", () => {
  it("one login can belong to several organizations", async () => {
    const consultant = await addUser("Consultant");
    await asSystem(db, (tx) =>
      tx.insert(schema.member).values([
        { organizationId: acme.organizationId, userId: consultant, role: "member" },
        { organizationId: globex.organizationId, userId: consultant, role: "admin" },
      ]),
    );
    const orgs = await listMemberships(db, consultant);
    expect(orgs.map((o) => [o.name, o.role])).toEqual([
      ["Acme", "member"],
      ["Globex", "admin"],
    ]);
    expect(await findMembershipBySlug(db, "acme", consultant)).toMatchObject({ role: "member" });
    // Not a member: same answer as an organization that does not exist.
    const stranger = await addUser("Stranger");
    expect(await findMembershipBySlug(db, "acme", stranger)).toBeNull();
    expect(await findMembershipBySlug(db, "nope", stranger)).toBeNull();
  });

  it("keeps at least one admin, and removal only affects that organization", async () => {
    const ctx = { ...acme };
    expect(await code(setMemberRole(ctx, { userId: acme.actor.userId, role: "member" }))).toBe(
      "forbidden",
    );
    const members = await listMembers(acme);
    const consultant = members.find((m) => m.name === "Consultant");
    if (!consultant) throw new Error("missing");
    await setMemberRole(acme, { userId: consultant.userId, role: "admin" });
    const asConsultant: PlanningContext = {
      ...acme,
      actor: { userId: consultant.userId, name: "Consultant", role: "admin" },
    };
    // Two admins now, so the consultant may demote the founder...
    await setMemberRole(asConsultant, { userId: acme.actor.userId, role: "member" });
    // ...but not leave the organization without any admin.
    const asFounder: PlanningContext = { ...acme, actor: { ...acme.actor, role: "member" } };
    expect(await code(removeMember(asFounder, { userId: consultant.userId }))).toBe("forbidden");
    await setMemberRole(asConsultant, { userId: acme.actor.userId, role: "admin" });
    await removeMember(acme, { userId: consultant.userId });
    expect((await listMembers(acme)).map((m) => m.name)).not.toContain("Consultant");
    expect((await listMemberships(db, consultant.userId)).map((o) => o.name)).toEqual(["Globex"]);
  });
});

describe("every tenant table is protected", () => {
  it("has row-level security enabled, forced, and a tenant_isolation policy", async () => {
    const result = await db.execute<{
      table: string;
      enabled: boolean;
      forced: boolean;
      policy: boolean;
    }>(sql`
      select c.relname as "table",
             c.relrowsecurity as enabled,
             c.relforcerowsecurity as forced,
             exists (select 1 from pg_policies p
                     where p.tablename = c.relname and p.policyname = 'tenant_isolation') as policy
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and exists (select 1 from pg_attribute a
                    where a.attrelid = c.oid and a.attname = 'organization_id' and not a.attisdropped)
      order by 1`);
    const rows = "rows" in result ? result.rows : result;
    expect(rows.length).toBeGreaterThan(20);
    const unprotected = rows
      .filter((r) => !r.enabled || !r.forced || !r.policy)
      .map((r) => r.table);
    expect(unprotected).toEqual([]);
  });
});
