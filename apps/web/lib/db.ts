import { createDb, type Db, databaseUrl } from "@shipped/db";

// One pool per server process. The global survives hot reloads in development.
const globalForDb = globalThis as unknown as { shippedDb?: Db };

/** Lazy, so that `next build` never needs a database. */
export function getDb(): Db {
  globalForDb.shippedDb ??= createDb(databaseUrl()).db;
  return globalForDb.shippedDb;
}
