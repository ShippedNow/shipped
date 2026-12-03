import { createHmac, timingSafeEqual } from "node:crypto";

/** The X-Hub-Signature-256 value GitHub sends for a body: "sha256=" and the hex HMAC. */
export function signatureFor(secret: string, body: string | Uint8Array): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

/**
 * Checks a delivery's X-Hub-Signature-256 against the raw body, in constant time. The body must
 * be the exact bytes received: parsing and re-serialising the JSON changes them.
 */
export function verifySignature(
  secret: string,
  body: string | Uint8Array,
  header: string | null | undefined,
): boolean {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(signatureFor(secret, body));
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
