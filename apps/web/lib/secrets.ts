import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

// Encrypts secrets the app keeps in the database, such as the GitHub App's private key.
// AES-256-GCM with a random 96-bit IV. The key comes from SHIPPED_SECRETS_KEY when it is set,
// otherwise from BETTER_AUTH_SECRET. Either way it goes through HKDF, so the stored key is never
// the raw environment value and the session-signing key is not reused as is.
//
// Rotating the source secret makes stored values unreadable. Set SHIPPED_SECRETS_KEY before
// rotating BETTER_AUTH_SECRET, or reconnect what was stored (for GitHub: create a new key).
//
// Each value is bound to a purpose (the AAD), so a ciphertext copied into another column fails
// to decrypt instead of being used as the wrong secret.

const VERSION = "v1";
const INFO = "shipped:secrets:v1";

function keyMaterial(): string {
  const explicit = process.env.SHIPPED_SECRETS_KEY;
  if (explicit) return explicit;
  const auth = process.env.BETTER_AUTH_SECRET;
  if (!auth) throw new Error("Neither SHIPPED_SECRETS_KEY nor BETTER_AUTH_SECRET is set");
  return auth;
}

function key(): Buffer {
  return Buffer.from(hkdfSync("sha256", keyMaterial(), Buffer.alloc(0), INFO, 32));
}

/** "v1:<iv>:<tag>:<ciphertext>", each part base64url. */
export function encryptSecret(plaintext: string, purpose: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(purpose));
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, data]
    .map((p) => (typeof p === "string" ? p : p.toString("base64url")))
    .join(":");
}

export function decryptSecret(stored: string, purpose: string): string {
  const [version, iv, tag, data] = stored.split(":");
  if (version !== VERSION || !iv || !tag || data === undefined)
    throw new Error("Stored secret is not in a format this version can read");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(purpose));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
