import { type Db, schema } from "@shipped/db";
import { eq } from "@shipped/db/orm";
import { createTestDatabase } from "@shipped/db/testing";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  type Auth,
  createAuth,
  createFirstAdmin,
  emailDomain,
  isWorkDomain,
  redeemImpersonation,
  removeDomainRule,
  setDomainRule,
  startImpersonation,
  workEmailProblem,
} from "./index";

const BASE = "http://localhost:3000";
let db: Db;
let drop: () => Promise<void>;
let auth: Auth;
let adminId: string;
let customerId: string;

function call(path: string, body: unknown, ip: string) {
  return auth.handler(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE, "fly-client-ip": ip },
      body: JSON.stringify(body),
    }),
  );
}

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  auth = createAuth({
    db,
    baseURL: BASE,
    secret: "test-secret-".repeat(4),
    signUp: true,
    signUpGuard: (email) => workEmailProblem(db, email),
    email: {
      sendVerification: async () => {},
      sendPasswordReset: async () => {},
      sendExistingAccount: async () => {},
    },
  });
  const r = await createFirstAdmin(auth, db, {
    name: "Ops",
    email: "ops@shipped.test",
    password: "correct horse battery",
  });
  if (!r.ok) throw new Error(r.message);
  adminId = r.userId;
  const res = await call(
    "/sign-up/email",
    { name: "Cara", email: "cara@acme.test", password: "a long enough password" },
    "198.51.100.1",
  );
  expect(res.status).toBe(200);
  const [cara] = await db.select().from(schema.user).where(eq(schema.user.email, "cara@acme.test"));
  if (!cara) throw new Error("no cara");
  customerId = cara.id;
});
afterAll(async () => drop?.());

describe("work email", () => {
  test("reads the domain, refusing junk", () => {
    expect(emailDomain(" Ann@Acme.COM ")).toBe("acme.com");
    expect(emailDomain("nope")).toBeNull();
    expect(emailDomain("a@localhost")).toBeNull();
  });

  test("free and disposable providers are refused; companies are not", async () => {
    expect(await isWorkDomain(db, "gmail.com")).toBe(false);
    expect(await isWorkDomain(db, "mailinator.com")).toBe(false);
    expect(await isWorkDomain(db, "acme.test")).toBe(true);
  });

  test("platform admins' rules override the list, both ways", async () => {
    await setDomainRule(db, { domain: "@Fastmail.com", kind: "allow", createdById: adminId });
    await setDomainRule(db, { domain: "rival.test", kind: "block", createdById: adminId });
    expect(await isWorkDomain(db, "fastmail.com")).toBe(true);
    expect(await isWorkDomain(db, "rival.test")).toBe(false);
    await removeDomainRule(db, "fastmail.com");
    expect(await isWorkDomain(db, "fastmail.com")).toBe(false);
    expect(
      await setDomainRule(db, { domain: "not a domain", kind: "block", createdById: adminId }),
    ).toMatchObject({ ok: false });
  });

  test("the sign-up endpoint itself refuses a personal address", async () => {
    const res = await call(
      "/sign-up/email",
      { name: "Pat", email: "pat@gmail.com", password: "a long enough password" },
      "198.51.100.2",
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { message: string }).message).toMatch(/work email/);
    const rows = await db.select().from(schema.user).where(eq(schema.user.email, "pat@gmail.com"));
    expect(rows).toEqual([]);
  });
});

describe("hosted setup", () => {
  test("stays open until a platform admin exists, not until anyone does", async () => {
    const { db: fresh, drop: dropFresh } = await createTestDatabase();
    try {
      const a = createAuth({ db: fresh, baseURL: BASE, secret: "test-secret-".repeat(4) });
      await fresh.insert(schema.user).values({ name: "Early", email: "early@acme.test" });
      expect(
        await createFirstAdmin(a, fresh, {
          name: "X",
          email: "x@x.test",
          password: "correct horse battery",
        }),
      ).toMatchObject({ ok: false, reason: "already_set_up" });
      const ok = await createFirstAdmin(
        a,
        fresh,
        { name: "Ops", email: "ops@x.test", password: "correct horse battery" },
        { until: "any-admin" },
      );
      expect(ok.ok).toBe(true);
      expect(
        await createFirstAdmin(
          a,
          fresh,
          { name: "Two", email: "two@x.test", password: "correct horse battery" },
          { until: "any-admin" },
        ),
      ).toMatchObject({ ok: false, reason: "already_set_up" });
    } finally {
      await dropFresh();
    }
  });
});

describe("impersonation", () => {
  test("a code works once and gives a session marked with the admin", async () => {
    const start = await startImpersonation(db, { adminId, targetUserId: customerId });
    if (!start.ok) throw new Error(start.message);
    const first = await redeemImpersonation(auth, db, start.code);
    if (!first.ok) throw new Error("redeem failed");
    expect(first.setCookies[0]).toMatch(/session_token=/);
    expect(first.setCookies[0]).toMatch(/HttpOnly/i);
    expect((await redeemImpersonation(auth, db, start.code)).ok).toBe(false);

    const cookie = first.setCookies.map((c) => c.split(";")[0]).join("; ");
    const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(session?.user.id).toBe(customerId);
    expect((session?.session as { impersonatedBy?: string } | undefined)?.impersonatedBy).toBe(
      adminId,
    );
    const left = (session?.session.expiresAt.getTime() ?? 0) - Date.now();
    expect(left).toBeLessThanOrEqual(60 * 60 * 1000);
  });

  test("refuses admins, banned people, unknown and expired codes", async () => {
    expect(await startImpersonation(db, { adminId, targetUserId: adminId })).toMatchObject({
      ok: false,
    });
    await db.update(schema.user).set({ banned: true }).where(eq(schema.user.id, customerId));
    expect(await startImpersonation(db, { adminId, targetUserId: customerId })).toMatchObject({
      ok: false,
    });
    await db.update(schema.user).set({ banned: false }).where(eq(schema.user.id, customerId));

    expect((await redeemImpersonation(auth, db, "made-up")).ok).toBe(false);
    const start = await startImpersonation(db, { adminId, targetUserId: customerId });
    if (!start.ok) throw new Error(start.message);
    await db
      .update(schema.verification)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(schema.verification.value, JSON.stringify({ adminId, userId: customerId })));
    expect((await redeemImpersonation(auth, db, start.code)).ok).toBe(false);
  });

  test("a code stops working if the admin loses the role before using it", async () => {
    const start = await startImpersonation(db, { adminId, targetUserId: customerId });
    if (!start.ok) throw new Error(start.message);
    await db.update(schema.user).set({ role: "user" }).where(eq(schema.user.id, adminId));
    try {
      expect((await redeemImpersonation(auth, db, start.code)).ok).toBe(false);
    } finally {
      await db.update(schema.user).set({ role: "admin" }).where(eq(schema.user.id, adminId));
    }
  });
});
