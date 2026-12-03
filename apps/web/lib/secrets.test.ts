import { afterEach, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "./secrets";

const saved = { ...process.env };

afterEach(() => {
  process.env.SHIPPED_SECRETS_KEY = saved.SHIPPED_SECRETS_KEY;
  process.env.BETTER_AUTH_SECRET = saved.BETTER_AUTH_SECRET;
  if (saved.SHIPPED_SECRETS_KEY === undefined) delete process.env.SHIPPED_SECRETS_KEY;
  if (saved.BETTER_AUTH_SECRET === undefined) delete process.env.BETTER_AUTH_SECRET;
});

describe("secrets", () => {
  it("round-trips, with a fresh IV each time", () => {
    delete process.env.SHIPPED_SECRETS_KEY;
    process.env.BETTER_AUTH_SECRET = "a".repeat(32);
    const pem = "-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----\n";
    const a = encryptSecret(pem, "github_app.private_key");
    const b = encryptSecret(pem, "github_app.private_key");
    expect(a.startsWith("v1:")).toBe(true);
    expect(a).not.toBe(b);
    expect(a).not.toContain("abc");
    expect(decryptSecret(a, "github_app.private_key")).toBe(pem);
  });

  it("refuses a value used for another purpose, tampered or under another key", () => {
    process.env.BETTER_AUTH_SECRET = "a".repeat(32);
    const stored = encryptSecret("hook-secret", "github_app.webhook_secret");
    expect(() => decryptSecret(stored, "github_app.private_key")).toThrow();
    const parts = stored.split(":");
    const data = Buffer.from(parts[3] ?? "", "base64url");
    data[0] = (data[0] ?? 0) ^ 1;
    parts[3] = data.toString("base64url");
    expect(() => decryptSecret(parts.join(":"), "github_app.webhook_secret")).toThrow();
    expect(() => decryptSecret("v0:x:y:z", "github_app.webhook_secret")).toThrow();
    process.env.SHIPPED_SECRETS_KEY = "another key";
    expect(() => decryptSecret(stored, "github_app.webhook_secret")).toThrow();
  });
});
