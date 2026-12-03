import { asSystem, type Db, type OrgScope, schema } from "@shipped/db";
import { eq } from "@shipped/db/orm";
import { createTestDatabase } from "@shipped/db/testing";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  type Auth,
  acceptInvitation,
  createAuth,
  createFirstAdmin,
  createInvitation,
  findOpenInvitation,
  joinWithInvitation,
  listOpenInvitations,
  revokeInvitation,
} from "./index";

let auth: Auth;
let db: Db;
let drop: () => Promise<void>;
let adminId: string;
let acme: OrgScope;
let globex: OrgScope;

async function makeOrg(name: string, slug: string): Promise<OrgScope> {
  const [org] = await asSystem(db, (tx) =>
    tx.insert(schema.organization).values({ name, slug, featureKeyPrefix: "SHP" }).returning(),
  );
  if (!org) throw new Error("no org");
  await asSystem(db, (tx) =>
    tx.insert(schema.member).values({ organizationId: org.id, userId: adminId, role: "admin" }),
  );
  return { db, organizationId: org.id };
}

async function membersOf(scope: OrgScope) {
  return asSystem(db, (tx) =>
    tx.select().from(schema.member).where(eq(schema.member.organizationId, scope.organizationId)),
  );
}

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  auth = createAuth({ db, baseURL: "http://localhost:3000", secret: "test-secret-".repeat(4) });
  const r = await createFirstAdmin(auth, db, {
    name: "Ada",
    email: "ada@example.test",
    password: "correct horse battery",
  });
  if (!r.ok) throw new Error(r.message);
  adminId = r.userId;
  acme = await makeOrg("Acme", "acme");
  globex = await makeOrg("Globex", "globex");
});
afterAll(async () => drop?.());

describe("invitations", () => {
  test("refuses a bad address and someone already in the organization", async () => {
    expect(await createInvitation(acme, { email: "nope", invitedById: adminId })).toMatchObject({
      ok: false,
      field: "email",
    });
    expect(
      await createInvitation(acme, { email: "ADA@example.test", invitedById: adminId }),
    ).toMatchObject({ ok: false, field: "email" });
  });

  test("a new person gets a login and a membership, once, with the invited role", async () => {
    const inv = await createInvitation(acme, {
      email: "Ben@Example.test",
      role: "admin",
      invitedById: adminId,
    });
    if (!inv.ok) throw new Error(inv.message);
    expect(inv.invitation.tokenHash).not.toContain(inv.token);
    expect(await findOpenInvitation(db, inv.token)).toMatchObject({
      email: "ben@example.test",
      organizationSlug: "acme",
      accountExists: false,
    });

    const short = await acceptInvitation(auth, db, {
      token: inv.token,
      name: "Ben",
      password: "x",
    });
    expect(short).toMatchObject({ ok: false, field: "password" });

    const results = await Promise.all([
      acceptInvitation(auth, db, { token: inv.token, name: "Ben", password: "a long password!" }),
      acceptInvitation(auth, db, { token: inv.token, name: "Ben", password: "a long password!" }),
    ]);
    expect(results.filter((r) => r.ok)).toEqual([
      { ok: true, email: "ben@example.test", organizationSlug: "acme" },
    ]);
    const [ben] = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.email, "ben@example.test"));
    // An organization admin is not a platform admin.
    expect(ben?.role).toBe("user");
    expect((await membersOf(acme)).find((m) => m.userId === ben?.id)?.role).toBe("admin");
    expect(await findOpenInvitation(db, inv.token)).toBeNull();
  });

  test("an existing login joins another organization only by signing in as that address", async () => {
    const inv = await createInvitation(globex, { email: "ben@example.test", invitedById: adminId });
    if (!inv.ok) throw new Error(inv.message);
    expect(await findOpenInvitation(db, inv.token)).toMatchObject({ accountExists: true });
    // Holding the link is not enough to attach someone's existing account.
    expect(
      await acceptInvitation(auth, db, {
        token: inv.token,
        name: "Ben",
        password: "a long password!",
      }),
    ).toMatchObject({ ok: false, reason: "sign_in" });
    expect(
      await joinWithInvitation(db, {
        token: inv.token,
        userId: adminId,
        email: "ada@example.test",
      }),
    ).toMatchObject({ ok: false, reason: "wrong_account" });
    const [ben] = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.email, "ben@example.test"));
    if (!ben) throw new Error("missing");
    expect(
      await joinWithInvitation(db, { token: inv.token, userId: ben.id, email: "Ben@example.test" }),
    ).toMatchObject({ ok: true, organizationSlug: "globex" });
    expect((await membersOf(globex)).find((m) => m.userId === ben.id)?.role).toBe("member");
  });

  test("invitations are per organization; a newer one replaces the older; revoked links stop", async () => {
    const first = await createInvitation(acme, { email: "cy@example.test", invitedById: adminId });
    const second = await createInvitation(acme, { email: "cy@example.test", invitedById: adminId });
    const elsewhere = await createInvitation(globex, {
      email: "cy@example.test",
      invitedById: adminId,
    });
    if (!first.ok || !second.ok || !elsewhere.ok) throw new Error("invite failed");
    expect(await findOpenInvitation(db, first.token)).toBeNull();
    expect(await findOpenInvitation(db, elsewhere.token)).not.toBeNull();
    expect((await listOpenInvitations(acme)).map((i) => i.email)).toEqual(["cy@example.test"]);
    // Revoking from the wrong organization does nothing.
    await revokeInvitation(globex, second.invitation.id);
    expect(await findOpenInvitation(db, second.token)).not.toBeNull();
    await revokeInvitation(acme, second.invitation.id);
    expect(await findOpenInvitation(db, second.token)).toBeNull();
  });

  test("an unknown or expired token finds nothing", async () => {
    expect(await findOpenInvitation(db, "not-a-token")).toBeNull();
    const inv = await createInvitation(acme, { email: "dee@example.test", invitedById: adminId });
    if (!inv.ok) throw new Error(inv.message);
    await asSystem(db, (tx) =>
      tx
        .update(schema.invitation)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(schema.invitation.id, inv.invitation.id)),
    );
    expect(await findOpenInvitation(db, inv.token)).toBeNull();
  });
});
