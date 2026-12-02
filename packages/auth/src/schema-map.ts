import { schema } from "@shipped/db";

/** The tables Better Auth's Drizzle adapter uses, keyed by its model names. */
export const authSchema = {
  user: schema.user,
  session: schema.session,
  account: schema.account,
  verification: schema.verification,
  rateLimit: schema.rateLimit,
};
