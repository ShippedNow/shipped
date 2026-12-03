import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { requireOrgAdmin } from "@/lib/org";
import { getInstanceStatus } from "@/lib/status";
import { SetPasswordForm } from "./forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Instance" };

function ago(date: Date): string {
  const seconds = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
  if (seconds < 90) return `${seconds} seconds ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 90) return `${minutes} minutes ago`;
  return `${Math.round(minutes / 60)} hours ago`;
}

type Params = Promise<{ org: string }>;

/** The deployment itself, for platform admins (user.role "admin"), not organization admins. */
export default async function InstancePage({ params }: { params: Params }) {
  const { session, href } = await requireOrgAdmin(params);
  if (session.user.role !== "admin") redirect(href("/admin"));
  const [status, { users }] = await Promise.all([
    getInstanceStatus(),
    getAuth().api.listUsers({
      headers: await headers(),
      query: { sortBy: "email", sortDirection: "asc", limit: 1000 },
    }),
  ]);
  const live = status.workers.filter((w) => w.live);
  const dbOk = status.database.ok;

  const sentence = !dbOk
    ? "Not ready. The web app cannot reach the database."
    : live.length === 0
      ? "Degraded. The database is reachable, but no worker has reported in the last 3 minutes."
      : `Ready. The database is reachable and ${live.length} ${live.length === 1 ? "worker is" : "workers are"} running.`;

  return (
    <>
      <div className="keel-stack">
        <span className="keel-eyebrow">Platform admin</span>
        <h1 className="app-title">Instance</h1>
        <p className="app-status">{sentence}</p>
      </div>

      <section className="app-tiles" aria-label="Checks">
        <div className={`keel-stat${dbOk ? "" : " is-flagged"}`}>
          <span className="keel-stat__label">Database</span>
          <span className="keel-stat__value">{dbOk ? "Reachable" : "Unreachable"}</span>
          <span className="keel-meta">
            {status.database.ok
              ? `Postgres ${status.database.version}, ${status.database.tables} tables`
              : status.database.error}
          </span>
        </div>
        <div className={`keel-stat${!dbOk || live.length > 0 ? "" : " is-flagged"}`}>
          <span className="keel-stat__label">Workers running</span>
          <span className="keel-stat__value">{live.length}</span>
          <span className="keel-meta">
            {status.workers[0]
              ? `Last heartbeat ${ago(status.workers[0].lastSeenAt)}`
              : "No heartbeat recorded"}
          </span>
        </div>
        <div className="keel-stat">
          <span className="keel-stat__label">Release</span>
          <span className="keel-stat__value">{status.release}</span>
          <span className="keel-meta">
            {status.region ? `Region ${status.region}` : "Running locally"}
          </span>
        </div>
      </section>

      <section className="keel-stack" aria-label="Workers">
        <h2 className="keel-panel__title">Workers</h2>
        {status.workers.length === 0 ? (
          <p className="keel-meta">No worker has written a heartbeat yet.</p>
        ) : (
          <div className="keel-list">
            {status.workers.map((w) => (
              <div className="keel-evidence" key={w.workerId}>
                <span className="keel-key">{w.workerId}</span>
                <span>
                  <span className="keel-evidence__title">Release {w.release ?? "unknown"}</span>
                  <br />
                  <span className="keel-meta">Last heartbeat {ago(w.lastSeenAt)}</span>
                </span>
                <span className={`keel-evidence__state${w.live ? " is-open" : ""}`}>
                  {w.live ? "Running" : "Stopped"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="keel-panel" style={{ maxWidth: 480 }}>
        <h2 className="keel-panel__title">Set a password by hand</h2>
        <p>
          For someone who forgot theirs; there is no email reset yet. It applies to their login in
          every organization, and signs them out everywhere.
        </p>
        <SetPasswordForm users={users.map((u) => ({ id: u.id, label: u.email }))} />
      </section>
    </>
  );
}
