import { type Db, schema } from "@shipped/db";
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
  listOpenInvitations,
  revokeInvitation,
} from "./index";

let auth: Auth;
let db: Db;
let drop: () => Promise<void>;
let adminId: string;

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
});
afterAll(async () => drop?.());

describe("invitations", () => {
  test("refuses a bad address and one that already has access", async () => {
    expect(await createInvitation(db, { email: "nope", invitedById: adminId })).toMatchObject({
      ok: false,
      field: "email",
    });
    expect(
      await createInvitation(db, { email: "ADA@example.test", invitedById: adminId }),
    ).toMatchObject({ ok: false, field: "email" });
  });

  test("stores only a hash and accepts once, with the invited role", async () => {
    const inv = await createInvitation(db, {
      email: "Ben@Example.test",
      role: "admin",
      invitedById: adminId,
    });
    if (!inv.ok) throw new Error(inv.message);
    expect(inv.invitation.tokenHash).not.toContain(inv.token);
    expect(inv.invitation.email).toBe("ben@example.test");
    expect(await findOpenInvitation(db, inv.token)).not.toBeNull();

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
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const [ben] = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.email, "ben@example.test"));
    expect(ben?.role).toBe("admin");
    expect(await findOpenInvitation(db, inv.token)).toBeNull();
  });

  test("a newer invitation replaces the older one, and revoked links stop working", async () => {
    const first = await createInvitation(db, { email: "cy@example.test", invitedById: adminId });
    const second = await createInvitation(db, { email: "cy@example.test", invitedById: adminId });
    if (!first.ok || !second.ok) throw new Error("invite failed");
    expect(await findOpenInvitation(db, first.token)).toBeNull();
    expect((await listOpenInvitations(db)).map((i) => i.email)).toEqual(["cy@example.test"]);
    await revokeInvitation(db, second.invitation.id);
    expect(await findOpenInvitation(db, second.token)).toBeNull();
    expect(
      await acceptInvitation(auth, db, {
        token: second.token,
        name: "Cy",
        password: "a long password!",
      }),
    ).toMatchObject({ ok: false, reason: "gone" });
  });

  test("an unknown or expired token finds nothing", async () => {
    expect(await findOpenInvitation(db, "not-a-token")).toBeNull();
    const inv = await createInvitation(db, { email: "dee@example.test", invitedById: adminId });
    if (!inv.ok) throw new Error(inv.message);
    await db
      .update(schema.invitation)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(schema.invitation.id, inv.invitation.id));
    expect(await findOpenInvitation(db, inv.token)).toBeNull();
  });
});
