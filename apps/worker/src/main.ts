import { hostname } from "node:os";
import { createDb, directDatabaseUrl, schema } from "@shipped/db";
import { PgBoss } from "pg-boss";

// One process type of the Shipped image. Runs background jobs from the pg-boss queue.
// It uses the direct database URL: pg-boss holds sessions that PgBouncer transaction mode breaks.

const HEARTBEAT_QUEUE = "system-heartbeat";

const workerId = process.env.FLY_MACHINE_ID ?? hostname();
const release = process.env.SHIPPED_RELEASE ?? "dev";
const startedAt = new Date();

const { db, pool } = createDb(directDatabaseUrl(), { max: 4 });
const boss = new PgBoss({ connectionString: directDatabaseUrl(), max: 4 });
boss.on("error", (err) => console.error("pg-boss error", err));

async function beat() {
  const now = new Date();
  await db
    .insert(schema.workerHeartbeat)
    .values({ workerId, release, startedAt, lastSeenAt: now })
    .onConflictDoUpdate({
      target: schema.workerHeartbeat.workerId,
      set: { release, startedAt, lastSeenAt: now },
    });
}

async function main() {
  await boss.start();
  await boss.createQueue(HEARTBEAT_QUEUE);
  // The heartbeat goes through the queue on purpose: a fresh row proves scheduling,
  // delivery and the database all work, not only that the process is up.
  await boss.schedule(HEARTBEAT_QUEUE, "* * * * *");
  await boss.work(HEARTBEAT_QUEUE, async () => {
    await beat();
  });
  await beat();
  console.log(`worker ${workerId} started, release ${release}`);
}

let stopping = false;
async function stop(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(`worker ${workerId} stopping on ${signal}`);
  try {
    await boss.stop({ graceful: true, timeout: 20_000 });
    await pool.end();
  } finally {
    process.exit(0);
  }
}
process.on("SIGTERM", () => void stop("SIGTERM"));
process.on("SIGINT", () => void stop("SIGINT"));

main().catch((err) => {
  console.error("worker failed to start", err);
  process.exit(1);
});
