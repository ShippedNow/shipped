import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { createDb, type Db } from "./client";

/**
 * The role test databases belong to. Superusers and BYPASSRLS roles skip row-level security,
 * so tests connect as an ordinary owner, as the app does on Fly (schema_admin).
 */
const TEST_ROLE = "shipped_tenant_test";

/**
 * A fresh, migrated database for one test file, dropped afterwards. Needs DATABASE_URL to
 * point at a server where that user can create roles and databases.
 */
export async function createTestDatabase(): Promise<{
  db: Db;
  /**
   * A one-connection handle with row-level security lifted for the whole session, for test
   * fixtures and assertions that look across organizations. Never pass it to code under test.
   */
  sys: Db;
  url: string;
  drop: () => Promise<void>;
}> {
  const base =
    process.env.TEST_DATABASE_ADMIN_URL ||
    process.env.DATABASE_URL_DIRECT ||
    process.env.DATABASE_URL;
  if (!base) throw new Error("DATABASE_URL is not set; database tests need Postgres");
  const name = `shipped_test_${randomBytes(4).toString("hex")}`;
  const admin = new pg.Client({ connectionString: base });
  await admin.connect();
  // Two test runs may create the role at once; the duplicate error is harmless.
  await admin
    .query(
      `do $$ begin
         if not exists (select 1 from pg_roles where rolname = '${TEST_ROLE}') then
           create role ${TEST_ROLE} login password '${TEST_ROLE}' nosuperuser nobypassrls;
         end if;
       end $$`,
    )
    .catch((err: { code?: string }) => {
      if (err.code !== "23505" && err.code !== "42710") throw err;
    });
  await admin.query(`create database ${name} owner ${TEST_ROLE}`);
  await admin.end();

  const url = new URL(base);
  url.pathname = `/${name}`;
  url.username = TEST_ROLE;
  url.password = TEST_ROLE;
  const { db, pool } = createDb(url.toString(), { max: 5 });
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
  });

  const system = createDb(url.toString(), { max: 1 });
  await system.pool.query("select set_config('app.rls_bypass', 'on', false)");

  return {
    db,
    sys: system.db,
    url: url.toString(),
    drop: async () => {
      await pool.end();
      await system.pool.end();
      const c = new pg.Client({ connectionString: base });
      await c.connect();
      await c.query(`drop database if exists ${name} with (force)`);
      await c.end();
    },
  };
}
