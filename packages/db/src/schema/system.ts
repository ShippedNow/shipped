import { text } from "drizzle-orm/pg-core";
import { pgTable, ts } from "./columns";

/** One row per worker process, so the web app can tell whether background work is running. */
export const workerHeartbeat = pgTable("worker_heartbeat", {
  workerId: text().primaryKey(),
  release: text(),
  startedAt: ts().notNull(),
  lastSeenAt: ts().notNull(),
});
