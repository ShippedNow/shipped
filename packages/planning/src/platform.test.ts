import { asSystem, type Db, schema, sql } from "@shipped/db";
import { eq } from "@shipped/db/orm";
import { createTestDatabase } from "@shipped/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createFeature,
  createGoal,
  createInitiative,
  createOrganization,
  createProductGroup,
  createRelease,
  deleteOrganization,
  domainJoinOpen,
  getOrganizationForPlatform,
  joinByDomain,
  listOrganizationsForPlatform,
  listPlatformAudit,
  listUsersForPlatform,
  type PlanningContext,
  PlanningError,
  platformTotals,
  reactivateOrganization,
  removeMember,
  setDomainJoin,
  suspendOrganization,
} from "./index";

let db: Db;
let sys: Db;
let drop: () => Promise<void>;
const ops = { id: "", email: "ops@shipped.test" };

async function addUser(name: string, domain = "acme.test"): Promise<string> {
  const [u] = await db
    .insert(schema.user)
    .values({ name, email: `${name.toLowerCase()}@${domain}`, emailVerified: true })
    .returning({ id: schema.user.id });
  if (!u) throw new Error("no user");
  return u.id;
}

async function orgWithDomain(
  founder: string,
  name: string,
  domain: string,
): Promise<PlanningContext> {
  const userId = await addUser(founder, domain);
  const actor = { userId, name: founder, role: "admin" as const };
  const org = await createOrganization(
    { db, client: "web", actor },
    { name, featureKeyPrefix: "SHP" },
    { domain },
  );
  return { db, organizationId: org.id, client: "web", actor };
}

async function errorCode(p: Promise<unknown>) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  return err instanceof PlanningError ? err.code : err;
}

beforeAll(async () => {
  ({ db, sys, drop } = await createTestDatabase());
  ops.id = await addUser("Ops", "shipped.test");
});
afterAll(async () => drop?.());

describe("organizations by email domain", () => {
  let acme: PlanningContext;

  it("the first person from a domain creates it; nobody else can claim it again", async () => {
    acme = await orgWithDomain("Ann", "Acme", "acme.test");
    const ben = await addUser("Ben");
    expect(
      await errorCode(
        createOrganization(
          { db, client: "web", actor: { userId: ben, name: "Ben", role: "admin" } },
          { name: "Acme Two", featureKeyPrefix: "ACM" },
          { domain: "ACME.test" },
        ),
      ),
    ).toBe("invalid");
  });

  it("colleagues join as members on their own, once", async () => {
    const cy = await addUser("Cy");
    const first = await joinByDomain(db, { userId: cy, name: "Cy", domain: "acme.test" });
    expect(first.status).toBe("joined");
    expect((await joinByDomain(db, { userId: cy, name: "Cy", domain: "acme.test" })).status).toBe(
      "already_member",
    );
    const [m] = await asSystem(db, (tx) =>
      tx.select().from(schema.member).where(eq(schema.member.userId, cy)),
    );
    expect(m?.role).toBe("member");
    expect(await joinByDomain(db, { userId: cy, name: "Cy", domain: "nobody.test" })).toEqual({
      status: "unclaimed",
    });
  });

  it("someone an admin removed doesn't come back on their own", async () => {
    const dee = await addUser("Dee");
    expect((await joinByDomain(db, { userId: dee, name: "Dee", domain: "acme.test" })).status).toBe(
      "joined",
    );
    await removeMember(acme, { userId: dee });
    expect((await joinByDomain(db, { userId: dee, name: "Dee", domain: "acme.test" })).status).toBe(
      "removed",
    );
  });

  it("admins can switch to invitation only", async () => {
    await setDomainJoin(acme, { open: false });
    const eve = await addUser("Eve");
    expect((await joinByDomain(db, { userId: eve, name: "Eve", domain: "acme.test" })).status).toBe(
      "closed",
    );
    await setDomainJoin(acme, { open: true });
    const org = (await getOrganizationForPlatform(db, acme.organizationId))?.organization;
    expect(org && domainJoinOpen(org)).toBe(true);
    const asMember: PlanningContext = { ...acme, actor: { ...acme.actor, role: "member" } };
    expect(await errorCode(setDomainJoin(asMember, { open: false }))).toBe("forbidden");
  });
});

describe("the master admin area", () => {
  let globex: PlanningContext;

  beforeAll(async () => {
    globex = await orgWithDomain("Gus", "Globex", "globex.test");
    const group = await createProductGroup(globex, { key: "PLAT", name: "Platform" });
    const goal = await createGoal(globex, { title: "Grow" });
    const initiative = await createInitiative(globex, { title: "Push", goalIds: [goal.id] });
    const release = await createRelease(globex, { name: "1.0", productGroupId: group.id });
    await createFeature(globex, {
      title: "Thing",
      productGroupId: group.id,
      initiativeId: initiative.id,
      releaseId: release.id,
    });
  });

  it("lists every organization and login, with counts", async () => {
    const orgs = await listOrganizationsForPlatform(db);
    expect(orgs.map((o) => o.name).sort()).toEqual(["Acme", "Globex"]);
    expect(orgs.find((o) => o.name === "Globex")).toMatchObject({
      memberCount: 1,
      featureCount: 1,
    });
    expect((await listOrganizationsForPlatform(db, { q: "glob" })).map((o) => o.name)).toEqual([
      "Globex",
    ]);
    const users = await listUsersForPlatform(db, { q: "gus@" });
    expect(users[0]?.memberships.map((m) => m.name)).toEqual(["Globex"]);
    expect(await platformTotals(db)).toMatchObject({ organizations: 2 });
  });

  it("suspends and reactivates, closing joining by domain meanwhile", async () => {
    await suspendOrganization(db, ops, { id: globex.organizationId, reason: "Unpaid" });
    const hal = await addUser("Hal", "globex.test");
    expect(
      (await joinByDomain(db, { userId: hal, name: "Hal", domain: "globex.test" })).status,
    ).toBe("suspended");
    await reactivateOrganization(db, ops, { id: globex.organizationId });
    expect(
      (await joinByDomain(db, { userId: hal, name: "Hal", domain: "globex.test" })).status,
    ).toBe("joined");
  });

  it("deletes only with the exact name, and takes every row of the organization with it", async () => {
    expect(
      await errorCode(
        deleteOrganization(db, ops, { id: globex.organizationId, confirmName: "globex" }),
      ),
    ).toBe("invalid");
    await deleteOrganization(db, ops, { id: globex.organizationId, confirmName: "Globex" });

    // Every table with an organization_id column, found from the catalog so new tables count.
    const tables = await sys.execute<{ table_name: string }>(sql`
      select table_name from information_schema.columns
      where table_schema = 'public' and column_name = 'organization_id'`);
    const names = (Array.isArray(tables) ? tables : tables.rows).map((r) => r.table_name);
    expect(names.length).toBeGreaterThan(15);
    for (const table of names) {
      const res = await sys.execute<{ n: number }>(
        sql`select count(*)::int as n from ${sql.identifier(table)} where organization_id = ${globex.organizationId}`,
      );
      const [row] = Array.isArray(res) ? res : res.rows;
      expect([table, row?.n]).toEqual([table, 0]);
    }
    // And every foreign key to organization cascades, including tables this test left empty.
    const fks = await sys.execute<{ conname: string }>(sql`
      select conname from pg_constraint
      where contype = 'f' and confrelid = 'organization'::regclass and confdeltype <> 'c'`);
    expect(Array.isArray(fks) ? fks : fks.rows).toEqual([]);
    // Logins stay; Acme is untouched.
    expect((await listUsersForPlatform(db, { q: "gus@" })).length).toBe(1);
    expect((await listOrganizationsForPlatform(db)).map((o) => o.name)).toEqual(["Acme"]);
    // The domain is free again.
    expect(
      (await joinByDomain(db, { userId: ops.id, name: "Ops", domain: "globex.test" })).status,
    ).toBe("unclaimed");
  });

  it("records what master admins did, and keeps it after a deletion", async () => {
    const log = await listPlatformAudit(db);
    expect(log.map((r) => r.action)).toEqual(["delete", "reactivate", "suspend"]);
    expect(log[0]).toMatchObject({ subjectLabel: "Globex", actorEmail: "ops@shipped.test" });
  });
});
