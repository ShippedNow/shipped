import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

export type Db = ReturnType<typeof createDb>["db"];

/** The pooled URL, for request handling. */
export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return url;
}

/**
 * The direct URL, for migrations and the worker. Advisory locks and long-held
 * sessions do not survive PgBouncer in transaction mode.
 */
export function directDatabaseUrl(): string {
  return process.env.DATABASE_URL_DIRECT || databaseUrl();
}

export function createDb(connectionString: string, options: { max?: number } = {}) {
  const pool = new pg.Pool({
    connectionString,
    max: options.max ?? Number(process.env.DATABASE_POOL_MAX ?? 10),
    // Fail fast when the database is unreachable instead of hanging a request.
    connectionTimeoutMillis: 5_000,
  });
  // Without a listener, an idle client error would crash the process.
  pool.on("error", (err) => console.error("postgres pool error", err));
  const db = drizzle({ client: pool });
  return { db, pool };
}
