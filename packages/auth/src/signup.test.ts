import type { Db } from "@shipped/db";
import { createTestDatabase } from "@shipped/db/testing";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Auth, createAuth, createFirstAdmin } from "./index";

const BASE = "http://localhost:3000";

let db: Db;
let drop: () => Promise<void>;
let hosted: Auth;
let selfHosted: Auth;
const sent: { kind: "verify" | "reset" | "existing"; email: string; url: string }[] = [];

function call(auth: Auth, path: string, body: unknown, ip = "203.0.113.9") {
  return auth.handler(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE, "fly-client-ip": ip },
      body: JSON.stringify(body),
    }),
  );
}

function last(kind: "verify" | "reset" | "existing", email: string): string {
  const m = [...sent].reverse().find((s) => s.kind === kind && s.email === email);
  if (!m) throw new Error(`no ${kind} email to ${email}`);
  return m.url;
}

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  const email = {
    sendVerification: async (to: { email: string }, url: string) => {
      sent.push({ kind: "verify", email: to.email, url });
    },
    sendPasswordReset: async (to: { email: string }, url: string) => {
      sent.push({ kind: "reset", email: to.email, url });
    },
    sendExistingAccount: async (to: { email: string }, url: string) => {
      sent.push({ kind: "existing", email: to.email, url });
    },
  };
  const secret = "test-secret-".repeat(4);
  hosted = createAuth({ db, baseURL: BASE, secret, signUp: true, email });
  selfHosted = createAuth({ db, baseURL: BASE, secret, email });
  // Setup refuses once anyone exists, so the platform admin comes first.
  const r = await createFirstAdmin(hosted, db, {
    name: "Ada",
    email: "ada@example.test",
    password: "correct horse battery",
  });
  if (!r.ok) throw new Error(r.message);
});
afterAll(async () => drop?.());

describe("public sign-up (hosted)", () => {
  test("needs a confirmed email before the first sign-in", async () => {
    const res = await call(hosted, "/sign-up/email", {
      name: "Zoe",
      email: "zoe@example.test",
      password: "a long enough password",
    });
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().join(";")).not.toContain("session_token=");
    const url = last("verify", "zoe@example.test");

    const early = await call(hosted, "/sign-in/email", {
      email: "zoe@example.test",
      password: "a long enough password",
    });
    expect(early.status).toBe(403);

    const verified = await hosted.handler(new Request(url, { headers: { origin: BASE } }));
    expect([200, 302]).toContain(verified.status);
    // Confirming signs the person in.
    expect(verified.headers.getSetCookie().join(";")).toContain("session_token=");

    const ok = await call(hosted, "/sign-in/email", {
      email: "zoe@example.test",
      password: "a long enough password",
    });
    expect(ok.status).toBe(200);
  });

  test("keeps the password rules", async () => {
    const res = await call(
      hosted,
      "/sign-up/email",
      { name: "Short", email: "short@example.test", password: "short" },
      "203.0.113.10",
    );
    expect(res.status).toBe(400);
  });

  test("a taken address gets the same answer, and its owner an email to sign in", async () => {
    const before = sent.length;
    const res = await call(
      hosted,
      "/sign-up/email",
      { name: "Ada again", email: "ada@example.test", password: "another long password" },
      "203.0.113.13",
    );
    // Same as a new address: 200, no session, so sign-up can't tell anyone who has a login.
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().join(";")).not.toContain("session_token=");
    const mail = sent.slice(before);
    expect(mail.map((m) => m.kind)).toEqual(["existing"]);
    expect(last("existing", "ada@example.test")).toBe(`${BASE}/sign-in`);

    // The existing password still works; the attempt changed nothing.
    const ok = await call(
      hosted,
      "/sign-in/email",
      { email: "ada@example.test", password: "correct horse battery" },
      "203.0.113.14",
    );
    expect(ok.status).toBe(200);
  });

  test("setup's admin is verified, so they can sign in at once", async () => {
    const res = await call(
      hosted,
      "/sign-in/email",
      { email: "ada@example.test", password: "correct horse battery" },
      "203.0.113.11",
    );
    expect(res.status).toBe(200);
  });
});

describe("self-hosted", () => {
  test("has no public sign-up", async () => {
    const res = await call(
      selfHosted,
      "/sign-up/email",
      { name: "Eve", email: "eve@example.test", password: "a long enough password" },
      "203.0.113.12",
    );
    expect(res.status).not.toBe(200);
  });
});

describe("password reset", () => {
  test("emails a link that sets a new password", async () => {
    const res = await call(
      selfHosted,
      "/request-password-reset",
      { email: "ada@example.test", redirectTo: `${BASE}/reset-password` },
      "203.0.113.13",
    );
    expect(res.status).toBe(200);
    const url = new URL(last("reset", "ada@example.test"));
    // Better Auth's link checks the token, then sends the browser to redirectTo?token=…
    const hop = await selfHosted.handler(new Request(url, { headers: { origin: BASE } }));
    const token = new URL(hop.headers.get("location") ?? "", BASE).searchParams.get("token");
    expect(token).toBeTruthy();
    const reset = await call(
      selfHosted,
      "/reset-password",
      { token, newPassword: "a brand new password" },
      "203.0.113.13",
    );
    expect(reset.status).toBe(200);
    const signIn = await call(
      selfHosted,
      "/sign-in/email",
      { email: "ada@example.test", password: "a brand new password" },
      "203.0.113.14",
    );
    expect(signIn.status).toBe(200);
  });

  test("says nothing about whether an address has an account", async () => {
    const res = await call(
      selfHosted,
      "/request-password-reset",
      { email: "nobody@example.test", redirectTo: `${BASE}/reset-password` },
      "203.0.113.15",
    );
    expect(res.status).toBe(200);
    expect(sent.some((s) => s.email === "nobody@example.test")).toBe(false);
  });
});
