import { createVerify, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  APP_EVENTS,
  appJwt,
  buildManifest,
  defaultAppName,
  GITHUB_LOGIN_PATTERN,
  manifestPostUrl,
  signatureFor,
  verifySignature,
} from "./index";

describe("webhook signatures", () => {
  const secret = "It's a Secret to Everybody";
  const body = "Hello, World!";

  it("matches GitHub's published example", () => {
    // From GitHub's "Validating webhook deliveries" docs.
    expect(signatureFor(secret, body)).toBe(
      "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17",
    );
    expect(verifySignature(secret, body, signatureFor(secret, body))).toBe(true);
  });

  it("verifies raw bytes the same as the string", () => {
    expect(
      verifySignature(secret, new TextEncoder().encode(body), signatureFor(secret, body)),
    ).toBe(true);
  });

  it("refuses a wrong, missing or malformed signature", () => {
    expect(verifySignature(secret, `${body} `, signatureFor(secret, body))).toBe(false);
    expect(verifySignature("other", body, signatureFor(secret, body))).toBe(false);
    expect(verifySignature(secret, body, null)).toBe(false);
    expect(verifySignature(secret, body, "sha1=abc")).toBe(false);
    expect(verifySignature(secret, body, "sha256=short")).toBe(false);
    expect(verifySignature("", body, signatureFor("", body))).toBe(false);
  });
});

describe("manifest", () => {
  const m = buildManifest({
    name: "Shipped Test",
    baseUrl: "https://app.shipped.now/",
    adminPath: "/acme/admin/github",
  });

  it("points every URL at the instance", () => {
    expect(m.hook_attributes).toEqual({
      url: "https://app.shipped.now/api/webhooks/github",
      active: true,
    });
    expect(m.redirect_url).toBe("https://app.shipped.now/acme/admin/github/callback");
    expect(m.setup_url).toBe("https://app.shipped.now/acme/admin/github");
  });

  it("asks only for read access and is private", () => {
    expect(m.public).toBe(false);
    expect(m.request_oauth_on_install).toBe(false);
    expect(m.default_permissions).toEqual({
      metadata: "read",
      contents: "read",
      pull_requests: "read",
      deployments: "read",
      actions: "read",
    });
    expect(Object.values(m.default_permissions).every((v) => v === "read")).toBe(true);
    expect(m.default_events).toEqual([...APP_EVENTS]);
    expect(m.default_events).toContain("deployment_status");
  });

  it("names the app within GitHub's limit", () => {
    expect(defaultAppName("Acme")).toBe("Shipped Acme");
    expect(defaultAppName("A very long organization name indeed").length).toBeLessThanOrEqual(34);
  });

  it("posts to an organization or to the person's own account", () => {
    expect(
      manifestPostUrl({ owner: { type: "organization", login: "ShippedNow" }, state: "s1" }),
    ).toBe("https://github.com/organizations/ShippedNow/settings/apps/new?state=s1");
    expect(manifestPostUrl({ owner: { type: "user" }, state: "a b" })).toBe(
      "https://github.com/settings/apps/new?state=a+b",
    );
  });

  it("accepts only real GitHub logins", () => {
    for (const ok of ["ShippedNow", "a", "a-b-c", "x".repeat(39)])
      expect(GITHUB_LOGIN_PATTERN.test(ok)).toBe(true);
    for (const bad of ["", "-a", "a-", "a--b", "a/b", "../x", "x".repeat(40)])
      expect(GITHUB_LOGIN_PATTERN.test(bad)).toBe(false);
  });
});

describe("app JWT", () => {
  it("is an RS256 token GitHub can verify with the app's public key", () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    // GitHub hands out PKCS#1 keys ("BEGIN RSA PRIVATE KEY").
    const pem = privateKey.export({ type: "pkcs1", format: "pem" }).toString();
    const now = Date.UTC(2026, 11, 3, 12, 0, 0);
    const token = appJwt("12345", pem, now);
    const [h, p, s] = token.split(".");
    expect(JSON.parse(Buffer.from(h ?? "", "base64url").toString())).toEqual({
      alg: "RS256",
      typ: "JWT",
    });
    const claims = JSON.parse(Buffer.from(p ?? "", "base64url").toString());
    expect(claims.iss).toBe("12345");
    expect(claims.iat).toBe(now / 1000 - 60);
    expect(claims.exp - claims.iat).toBeLessThanOrEqual(600);
    const v = createVerify("RSA-SHA256");
    v.update(`${h}.${p}`);
    expect(v.verify(publicKey, Buffer.from(s ?? "", "base64url"))).toBe(true);
  });
});
