import { type Auth, createAuth } from "@shipped/auth";
import { getDb } from "./db";

const globalForAuth = globalThis as unknown as { shippedAuth?: Auth };

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** Lazy, so that `next build` needs neither a database nor secrets. */
export function getAuth(): Auth {
  globalForAuth.shippedAuth ??= createAuth({
    db: getDb(),
    baseURL: required("BETTER_AUTH_URL"),
    secret: required("BETTER_AUTH_SECRET"),
  });
  return globalForAuth.shippedAuth;
}
