import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDb, directDatabaseUrl } from "./client";

// Runs as the Fly release command, before new machines start. Uses the direct URL.
const migrationsFolder =
  process.env.MIGRATIONS_DIR ?? fileURLToPath(new URL("../drizzle", import.meta.url));

const { db, pool } = createDb(directDatabaseUrl(), { max: 1 });
try {
  await migrate(db, { migrationsFolder });
  console.log(`migrations applied from ${migrationsFolder}`);
} finally {
  await pool.end();
}
