import { bigint, boolean, index, integer, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, pgTable, ts, updatedAt } from "./columns";
import { organization } from "./planning";

// Tables Better Auth reads and writes. Shapes follow `npx auth generate` for our config
// (email and password, admin plugin, database rate limits), with uuidv7 keys and timestamptz.
// Change them only alongside a Better Auth upgrade, and regenerate to compare.

export const user = pgTable("user", {
  id: id(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  // Admin plugin. "admin" here is a platform admin, who runs the instance; roles inside an
  // organization live on member.
  role: text(),
  banned: boolean().default(false),
  banReason: text(),
  banExpires: ts(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    token: text().notNull().unique(),
    expiresAt: ts().notNull(),
    ipAddress: text(),
    userAgent: text(),
    impersonatedBy: uuid(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

/** One row per sign-in method. providerId is "credential" for a password, later "microsoft". */
export const account = pgTable(
  "account",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accountId: text().notNull(),
    providerId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: ts(),
    refreshTokenExpiresAt: ts(),
    scope: text(),
    // Hashed by Better Auth (scrypt). Never read it anywhere else.
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: id(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: ts().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export const rateLimit = pgTable("rate_limit", {
  id: id(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  lastRequest: bigint({ mode: "number" }).notNull(),
});

/**
 * A one-time link an admin sends so someone can join and choose their own password. Only a
 * SHA-256 hash of the token is stored; the link itself is shown once, to the admin who made it.
 */
export const invitation = pgTable(
  "invitation",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    id: id(),
    email: text().notNull(),
    name: text(),
    // "admin" or "member": the membership role given when the invitation is accepted.
    role: text().notNull().default("member"),
    tokenHash: text().notNull().unique(),
    invitedById: uuid().references(() => user.id, { onDelete: "set null" }),
    expiresAt: ts().notNull(),
    acceptedAt: ts(),
    acceptedUserId: uuid().references(() => user.id, { onDelete: "set null" }),
    revokedAt: ts(),
    createdAt: createdAt(),
  },
  (t) => [
    index("invitation_email_idx").on(t.email),
    index("invitation_org_idx").on(t.organizationId),
  ],
);
