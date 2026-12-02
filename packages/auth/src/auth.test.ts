import type { Db } from "@shipped/db";
import { createTestDatabase } from "@shipped/db/testing";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Auth, createAuth, createFirstAdmin, hasAnyUser } from "./index";

const BASE = "http://localhost:3000";
const ADMIN = { name: "Ada Admin", email: "ada@example.test", password: "correct horse battery" };

let auth: Auth;
let db: Db;
let drop: () => Promise<void>;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  auth = createAuth({ db, baseURL: BASE, secret: "test-secret-".repeat(4) });
});
afterAll(async () => drop?.());

/** Calls the auth endpoints the way a browser on the app's origin would. */
function call(path: string, body: unknown, init: { cookie?: string; ip?: string } = {}) {
  return auth.handler(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: BASE,
        "fly-client-ip": init.ip ?? "203.0.113.1",
        ...(init.cookie ? { cookie: init.cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

function cookieFrom(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

describe("first admin", () => {
  test("an empty instance has no users", async () => {
    expect(await hasAnyUser(db)).toBe(false);
  });

  test("setup rejects a short password and creates nobody", async () => {
    const result = await createFirstAdmin(auth, db, { ...ADMIN, password: "short" });
    expect(result.ok).toBe(false);
    expect(await hasAnyUser(db)).toBe(false);
  });

  test("two simultaneous setups create exactly one admin", async () => {
    const results = await Promise.all([
      createFirstAdmin(auth, db, ADMIN),
      createFirstAdmin(auth, db, { ...ADMIN, email: "eve@example.test" }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ reason: "already_set_up" });
  });

  test("the admin's id is a Postgres uuid and the role is admin", async () => {
    const res = await call("/sign-in/email", { email: ADMIN.email, password: ADMIN.password });
    expect(res.status).toBe(200);
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: cookieFrom(res) }),
    });
    expect(session?.user.role).toBe("admin");
    expect(session?.user.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  });
});

describe("sign-in", () => {
  test("self sign-up is disabled", async () => {
    const res = await call("/sign-up/email", {
      name: "Mallory",
      email: "mallory@example.test",
      password: "long enough password",
    });
    expect(res.ok).toBe(false);
  });

  test("a wrong password is refused without a session cookie", async () => {
    const res = await call("/sign-in/email", { email: ADMIN.email, password: "wrong password!" });
    expect(res.status).toBe(401);
    expect(res.headers.getSetCookie()).toHaveLength(0);
  });

  test("sign-out ends the session", async () => {
    const signIn = await call("/sign-in/email", { email: ADMIN.email, password: ADMIN.password });
    const cookie = cookieFrom(signIn);
    await call("/sign-out", {}, { cookie });
    expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
  });

  test("repeated failures from one address are rate limited", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) {
      const res = await call(
        "/sign-in/email",
        { email: ADMIN.email, password: "wrong password!" },
        { ip: "198.51.100.7" },
      );
      statuses.push(res.status);
    }
    expect(statuses).toContain(429);
  });
});

describe("admin user management", () => {
  async function adminHeaders() {
    const res = await call("/sign-in/email", { email: ADMIN.email, password: ADMIN.password });
    return new Headers({ cookie: cookieFrom(res) });
  }

  test("an admin creates a user who can then sign in", async () => {
    const headers = await adminHeaders();
    await auth.api.createUser({
      headers,
      body: { name: "Uma User", email: "uma@example.test", password: "another long password" },
    });
    const res = await call(
      "/sign-in/email",
      { email: "uma@example.test", password: "another long password" },
      { ip: "203.0.113.9" },
    );
    expect(res.status).toBe(200);
  });

  test("admins cannot set a password shorter than the minimum", async () => {
    const headers = await adminHeaders();
    await expect(
      auth.api.createUser({
        headers,
        body: { name: "Short", email: "short@example.test", password: "short" },
      }),
    ).rejects.toThrow(/at least 12/);
    const { users } = await auth.api.listUsers({ headers, query: {} });
    const uma = users.find((u) => u.email === "uma@example.test");
    await expect(
      auth.api.setUserPassword({ headers, body: { userId: uma?.id ?? "", newPassword: "short" } }),
    ).rejects.toThrow(/at least 12/);
  });

  test("a non-admin cannot create users", async () => {
    const res = await call(
      "/sign-in/email",
      { email: "uma@example.test", password: "another long password" },
      { ip: "203.0.113.10" },
    );
    const headers = new Headers({ cookie: cookieFrom(res) });
    await expect(
      auth.api.createUser({
        headers,
        body: { name: "X", email: "x@example.test", password: "yet another long one" },
      }),
    ).rejects.toThrow();
  });
});
