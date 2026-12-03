import { listPlatformAudit } from "@shipped/planning";
import type { Metadata } from "next";
import { getDb } from "@/lib/db";
import { ago } from "../format";

export const metadata: Metadata = { title: "Activity" };

const VERBS: Record<string, string> = {
  suspend: "suspended",
  reactivate: "reactivated",
  delete: "deleted",
  ban: "banned",
  unban: "unbanned",
  revoke_sessions: "signed out everywhere",
  impersonate: "signed in as",
  grant_admin: "made a master admin:",
  revoke_admin: "removed master admin access from",
  domain_rule: "changed the domain rule for",
};

function detail(d: Record<string, unknown> | null): string {
  if (!d) return "";
  return Object.entries(d)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(" · ");
}

export default async function ActivityPage() {
  const rows = await listPlatformAudit(getDb());
  return (
    <>
      <div className="keel-stack">
        <span className="keel-eyebrow">Master admin</span>
        <h1 className="app-title">Activity</h1>
        <p className="app-status">
          What master admins did, newest first. Kept after an organization is deleted.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="keel-meta">Nothing yet.</p>
      ) : (
        <table className="keel-table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Who</th>
              <th scope="col">What</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="keel-meta" title={r.at.toISOString()}>
                  {ago(r.at)}
                </td>
                <td>{r.actorEmail}</td>
                <td>
                  {VERBS[r.action] ?? r.action} <strong>{r.subjectLabel ?? r.subjectId}</strong>
                  {r.detail ? <span className="keel-meta"> {detail(r.detail)}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
