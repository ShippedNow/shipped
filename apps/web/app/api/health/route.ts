import { release } from "@/lib/status";

export const dynamic = "force-dynamic";

/** Liveness: the process is up. Does not touch the database. */
export function GET() {
  return Response.json({ ok: true, release: release() });
}
