import type { Db } from "@shipped/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { ACCOUNT_EXISTS, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, passwordProblem } from "./rules";
import { authSchema } from "./schema-map";

export {
  ACCOUNT_EXISTS,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  newPasswordProblem,
  PASSWORDS_DIFFER,
  passwordProblem,
} from "./rules";

// The admin plugin's routes do not apply emailAndPassword's length limits (Better Auth 1.7.29),
// so they are checked here for every caller, HTTP or server.
const ADMIN_PASSWORD_PATHS = new Set(["/admin/create-user", "/admin/set-user-password"]);

function beforeHook(signUp: boolean, signUpGuard: AuthConfig["signUpGuard"]) {
  return createAuthMiddleware(async (ctx) => {
    if (ADMIN_PASSWORD_PATHS.has(ctx.path)) {
      const body = ctx.body as { password?: unknown; newPassword?: unknown } | undefined;
      const password = ctx.path === "/admin/create-user" ? body?.password : body?.newPassword;
      const problem = passwordProblem(password);
      if (problem) throw new APIError("BAD_REQUEST", { message: problem });
    }
    // On the endpoint itself, not only the form, so calling the API directly gets the same answer.
    if (ctx.path === "/sign-up/email" && signUp) {
      const raw = (ctx.body as { email?: unknown } | undefined)?.email;
      const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
      // A taken address is told to sign in. Better Auth would answer with a generic success
      // (email confirmation is on), which hides who has a login but leaves the owner waiting
      // for an email that never comes. Shipped chose to say so (#62): sign-up is work email
      // only and rate limited. Checked before the work-email rules, so an existing login at an
      // invitation-only company is still sent to sign in.
      if (email && (await ctx.context.internalAdapter.findUserByEmail(email))) {
        throw new APIError("UNPROCESSABLE_ENTITY", {
          message: "That email already has an account. Sign in instead.",
          code: ACCOUNT_EXISTS,
        });
      }
      const problem = signUpGuard ? await signUpGuard(email) : null;
      if (problem) throw new APIError("BAD_REQUEST", { message: problem, code: "SIGN_UP_REFUSED" });
    }
  });
}

export type AuthConfig = {
  db: Db;
  /** Public origin of the web app, for example https://shipped-test.fly.dev. */
  baseURL: string;
  /** At least 32 random characters. Signs session cookies. */
  secret: string;
  /** Extra origins allowed to call the auth endpoints, beyond baseURL. */
  trustedOrigins?: string[];
  /** In the Next.js app: lets server actions that sign someone in set the session cookie. */
  nextCookies?: boolean;
  /**
   * Public sign-up, for the hosted service. Anyone may create a login, and must confirm their
   * email before they can sign in. Needs `email`.
   */
  signUp?: boolean;
  /**
   * Checked before every public sign-up. Returns why the address can't sign up (a personal
   * address, or a company that only takes invitations), or null to allow it.
   */
  signUpGuard?: (email: string) => Promise<string | null>;
  /** Sends verification and password-reset emails. Without it, neither is offered. */
  email?: {
    sendVerification: (to: { email: string; name: string }, url: string) => Promise<void>;
    sendPasswordReset: (to: { email: string; name: string }, url: string) => Promise<void>;
  };
};

/**
 * Local email and password sign-in. Self-hosted, sign-up is off: the first admin is created on
 * the setup page and everyone else is invited. Hosted, anyone with a work email may sign up.
 * Entra SSO is added later as a second method.
 */
export function createAuth(config: AuthConfig) {
  if (config.signUp && !config.email) throw new Error("Public sign-up needs email delivery.");
  const signUp = Boolean(config.signUp);
  const email = config.email;
  return betterAuth({
    appName: "Shipped",
    baseURL: config.baseURL,
    secret: config.secret,
    trustedOrigins: config.trustedOrigins,
    database: drizzleAdapter(config.db, { provider: "pg", schema: authSchema }),
    advanced: {
      // Postgres generates uuidv7 keys, matching every other table.
      database: { generateId: false },
      // Fly's proxy puts the caller's address here. Rate limits key on it.
      ipAddress: { ipAddressHeaders: ["fly-client-ip", "x-forwarded-for"] },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: !signUp,
      // With public sign-up, a session only after the address is confirmed. Accounts made by
      // setup or by accepting an invitation are marked verified when they are created.
      requireEmailVerification: signUp,
      sendResetPassword: email
        ? async ({ user, url }) =>
            email.sendPasswordReset({ email: user.email, name: user.name }, url)
        : undefined,
      resetPasswordTokenExpiresIn: 60 * 60,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      // Signing in elsewhere stays valid after a reset; an admin can revoke sessions.
      revokeSessionsOnPasswordReset: true,
    },
    emailVerification: email
      ? {
          sendOnSignUp: signUp,
          sendOnSignIn: signUp,
          autoSignInAfterVerification: true,
          expiresIn: 60 * 60,
          sendVerificationEmail: async ({ user, url }) =>
            email.sendVerification({ email: user.email, name: user.name }, url),
        }
      : undefined,
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: {
      enabled: true,
      // In the database, so the limit holds across web machines and restarts.
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        // Each of these sends an email, so they are kept slow.
        "/sign-up/email": { window: 60, max: 3 },
        "/request-password-reset": { window: 60, max: 3 },
        "/send-verification-email": { window: 60, max: 3 },
      },
    },
    hooks: { before: beforeHook(signUp, config.signUpGuard) },
    plugins: [
      admin({ defaultRole: "user", adminRoles: ["admin"] }),
      // Must stay last: it copies cookies set by every other plugin onto the Next response.
      ...(config.nextCookies ? [nextCookies()] : []),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type Session = Auth["$Infer"]["Session"];

export {
  type DomainRule,
  emailDomain,
  isBuiltInFreeDomain,
  isWorkDomain,
  listDomainRules,
  normalizeDomain,
  removeDomainRule,
  setDomainRule,
  WORK_EMAIL_MESSAGE,
  workEmailProblem,
} from "./email-domains";
export {
  IMPERSONATION_SECONDS,
  type RedeemResult,
  redeemImpersonation,
  type StartResult,
  startImpersonation,
} from "./impersonation";
export {
  type AcceptResult,
  acceptInvitation,
  createInvitation,
  findOpenInvitation,
  INVITE_DAYS,
  type Invitation,
  type InviteResult,
  joinWithInvitation,
  listOpenInvitations,
  type OpenInvitation,
  revokeInvitation,
} from "./invites";
export {
  createFirstAdmin,
  type FirstAdminResult,
  hasAnyPlatformAdmin,
  hasAnyUser,
} from "./setup";
