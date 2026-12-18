import { type Auth, createAuth, emailDomain, workEmailProblem } from "@shipped/auth";
import { existingAccountMessage, resetPasswordMessage, verifyEmailMessage } from "@shipped/email";
import { domainJoinOpen, findOrganizationByDomain } from "@shipped/planning";
import { getDb } from "./db";
import { getMailer } from "./email";
import { mode } from "./mode";
import { platformOrigin } from "./platform-host";

const globalForAuth = globalThis as unknown as { shippedAuth?: Auth };

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/**
 * Other origins that may call the auth endpoints, comma separated. An instance answers on its
 * Fly hostname as well as its custom one (app.shipped.now), and sign-in should work on both.
 */
function trustedOrigins(): string[] {
  const own = process.env.FLY_APP_NAME ? [`https://${process.env.FLY_APP_NAME}.fly.dev`] : [];
  // The master admin area signs in on its own hostname.
  const admin = platformOrigin();
  if (admin) own.push(admin);
  const extra = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [...own, ...extra];
}

function authEmail() {
  const mailer = getMailer();
  if (!mailer) return undefined;
  return {
    sendVerification: (to: { email: string; name: string }, url: string) =>
      mailer.send(verifyEmailMessage(to, url)),
    sendPasswordReset: (to: { email: string; name: string }, url: string) =>
      mailer.send(resetPasswordMessage(to, url)),
    sendExistingAccount: (to: { email: string; name: string }, signInUrl: string) =>
      mailer.send(existingAccountMessage(to, signInUrl)),
  };
}

/**
 * Hosted sign-up takes work addresses only, and not from a company whose admins turned off
 * joining by domain: they would make a login and then have nowhere to go.
 */
async function signUpGuard(email: string): Promise<string | null> {
  const db = getDb();
  const problem = await workEmailProblem(db, email);
  if (problem) return problem;
  const domain = emailDomain(email);
  const org = domain ? await findOrganizationByDomain(db, domain) : null;
  if (org?.suspendedAt)
    return `${org.name}'s Shipped account is suspended, so it isn't taking new people.`;
  if (org && !domainJoinOpen(org))
    return `${org.name} adds people by invitation. Ask an admin there to invite you.`;
  return null;
}

/** Public sign-up: only on the hosted service, and only when email can be sent. */
export function signUpOpen(): boolean {
  return mode() === "hosted" && getMailer() !== null;
}

/** Whether "Forgot password" can work here. */
export function passwordResetAvailable(): boolean {
  return getMailer() !== null;
}

/** Lazy, so that `next build` needs neither a database nor secrets. */
export function getAuth(): Auth {
  globalForAuth.shippedAuth ??= createAuth({
    db: getDb(),
    baseURL: required("BETTER_AUTH_URL"),
    secret: required("BETTER_AUTH_SECRET"),
    trustedOrigins: trustedOrigins(),
    nextCookies: true,
    signUp: signUpOpen(),
    signUpGuard,
    email: authEmail(),
  });
  return globalForAuth.shippedAuth;
}

/** An absolute link into this instance, on its public origin (BETTER_AUTH_URL). */
export function appUrl(path: string): string {
  return new URL(path, required("BETTER_AUTH_URL")).toString();
}
