import { schema, sql } from "@shipped/db";
import { getDb } from "./db";

/** A worker that has not written a heartbeat for this long is treated as down. */
const WORKER_STALE_MS = 3 * 60 * 1000;

export type InstanceStatus = {
  database: { ok: true; version: string; tables: number } | { ok: false; error: string };
  workers: { workerId: string; release: string | null; lastSeenAt: Date; live: boolean }[];
  release: string;
  region: string | null;
};

export const release = () => process.env.SHIPPED_RELEASE ?? "dev";

/** Rejects if the database does not answer within the readiness check's own timeout. */
export async function pingDatabase(timeoutMs = 3_000): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`database did not answer in ${timeoutMs}ms`)),
      timeoutMs,
    );
  });
  try {
    await Promise.race([getDb().execute(sql`select 1`), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function getInstanceStatus(): Promise<InstanceStatus> {
  const base = { release: release(), region: process.env.FLY_REGION ?? null };
  try {
    const db = getDb();
    const info = await db.execute<{ version: string; tables: number }>(sql`
      select split_part(current_setting('server_version'), ' ', 1) as version,
             (select count(*)::int from information_schema.tables where table_schema = 'public') as tables
    `);
    const row = info.rows[0];
    const beats = await db.select().from(schema.workerHeartbeat);
    const now = Date.now();
    return {
      ...base,
      database: { ok: true, version: row?.version ?? "unknown", tables: row?.tables ?? 0 },
      workers: beats
        .map((b) => ({
          workerId: b.workerId,
          release: b.release,
          lastSeenAt: b.lastSeenAt,
          live: now - b.lastSeenAt.getTime() < WORKER_STALE_MS,
        }))
        .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime()),
    };
  } catch (err) {
    return {
      ...base,
      database: { ok: false, error: err instanceof Error ? err.message : String(err) },
      workers: [],
    };
  }
}
