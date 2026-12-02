import { pingDatabase, release } from "@/lib/status";

export const dynamic = "force-dynamic";

/** Readiness: the process can reach its database. Fly routes traffic on this check. */
export async function GET() {
  try {
    await pingDatabase();
    return Response.json({ ok: true, release: release() });
  } catch (err) {
    console.error("readiness check failed", err);
    return Response.json({ ok: false, release: release() }, { status: 503 });
  }
}
