import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { createDb, type Db } from "./client";

/**
 * A fresh, migrated database for one test file, dropped afterwards. Needs DATABASE_URL to
 * point at a server where that user can create databases.
 */
export async function createTestDatabase(): Promise<{
  db: Db;
  url: string;
  drop: () => Promise<void>;
}> {
  const base = process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL;
  if (!base) throw new Error("DATABASE_URL is not set; database tests need Postgres");
  const name = `shipped_test_${randomBytes(4).toString("hex")}`;
  const admin = new pg.Client({ connectionString: base });
  await admin.connect();
  await admin.query(`create database ${name}`);
  await admin.end();

  const url = new URL(base);
  url.pathname = `/${name}`;
  const { db, pool } = createDb(url.toString(), { max: 5 });
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
  });

  return {
    db,
    url: url.toString(),
    drop: async () => {
      await pool.end();
      const c = new pg.Client({ connectionString: base });
      await c.connect();
      await c.query(`drop database if exists ${name} with (force)`);
      await c.end();
    },
  };
}
