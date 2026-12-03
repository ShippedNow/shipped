import { type Db, schema, sql } from "@shipped/db";
import type { Auth } from "./index";

/** Any fixed number works; it only has to be unique among this app's advisory locks. */
const FIRST_ADMIN_LOCK = 7_301_001;

export async function hasAnyUser(db: Db): Promise<boolean> {
  const rows = await db.select({ id: schema.user.id }).from(schema.user).limit(1);
  return rows.length > 0;
}

export type FirstAdminResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "already_set_up" | "invalid"; message: string };

/**
 * Creates the first admin on an empty instance. Refuses once any user exists, so the setup
 * page cannot be used to add accounts later. A transaction-scoped advisory lock stops two
 * simultaneous submissions from both succeeding.
 */
export async function createFirstAdmin(
  auth: Auth,
  db: Db,
  input: { name: string; email: string; password: string },
): Promise<FirstAdminResult> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${FIRST_ADMIN_LOCK})`);
    const existing = await tx.select({ id: schema.user.id }).from(schema.user).limit(1);
    if (existing.length > 0) {
      return {
        ok: false,
        reason: "already_set_up",
        message: "This instance already has an admin.",
      } as const;
    }
    try {
      // No headers: a server-side call, which the admin plugin allows without a session.
      // It writes through Better Auth's own pool, outside this transaction; the lock is held
      // until this transaction ends, which is after the user exists.
      const { user } = await auth.api.createUser({
        body: {
          name: input.name,
          email: input.email,
          password: input.password,
          role: "admin",
          // Whoever holds the setup code runs the instance; there is nothing to confirm.
          data: { emailVerified: true },
        },
      });
      return { ok: true, userId: user.id } as const;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not create the admin.";
      return { ok: false, reason: "invalid", message } as const;
    }
  });
}
