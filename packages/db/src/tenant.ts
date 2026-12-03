import { sql } from "drizzle-orm";
import type { Db } from "./client";

// Every organization's rows are protected by row-level security (migration tenant_rls). These two
// helpers are the only ways in: withOrg for one organization's data, asSystem for the few paths
// that must cross organizations. A query run outside both sees no tenant rows at all.

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type Executor = Db | Tx;

/** Where a read or write happens: a database (or an open transaction) and one organization. */
export type OrgScope = { db: Executor; organizationId: string };

/**
 * Runs `fn` in a transaction that can see only `organizationId`'s rows. Inside an open
 * transaction this becomes a savepoint; set_config(..., true) still ends with it.
 */
export async function withOrg<T>(scope: OrgScope, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return scope.db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.org_id', ${scope.organizationId}, true)`);
    return fn(tx);
  });
}

/**
 * Runs `fn` with row-level security lifted, for paths that legitimately span organizations:
 * creating an organization, listing a person's memberships, finding an invitation by its token,
 * webhook intake by installation, and worker jobs. Keep each use small and filter by hand.
 */
export async function asSystem<T>(db: Executor, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.rls_bypass', 'on', true)`);
    return fn(tx);
  });
}
