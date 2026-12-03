import {
  listOrganizationsForPlatform,
  listUsersForPlatform,
  platformTotals,
} from "@shipped/planning";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { platformHref } from "@/lib/platform";
import { ago, plural } from "./format";

export default async function PlatformHome() {
  const db = getDb();
  const [totals, orgs, users] = await Promise.all([
    platformTotals(db),
    listOrganizationsForPlatform(db),
    listUsersForPlatform(db, { limit: 8 }),
  ]);
  const t = totals ?? {
    organizations: 0,
    suspended: 0,
    users: 0,
    unverified: 0,
    new_users_7d: 0,
    new_orgs_7d: 0,
  };
  return (
    <>
      <div className="keel-stack">
        <span className="keel-eyebrow">Master admin</span>
        <h1 className="app-title">Overview</h1>
        <p className="app-status">
          {plural(t.organizations, "organization")} and {plural(t.users, "login")} on Shipped.{" "}
          {t.new_orgs_7d || t.new_users_7d
            ? `In the last 7 days, ${plural(t.new_orgs_7d, "organization")} and ${plural(t.new_users_7d, "login")} were created.`
            : "Nothing new in the last 7 days."}
        </p>
      </div>
      <section className="app-tiles" aria-label="Totals">
        <div className="keel-stat">
          <span className="keel-stat__label">Organizations</span>
          <span className="keel-stat__value">{t.organizations}</span>
          <span className="keel-meta">{t.suspended} suspended</span>
        </div>
        <div className="keel-stat">
          <span className="keel-stat__label">Logins</span>
          <span className="keel-stat__value">{t.users}</span>
          <span className="keel-meta">{t.unverified} haven't confirmed their email</span>
        </div>
        <div className="keel-stat">
          <span className="keel-stat__label">New this week</span>
          <span className="keel-stat__value">{t.new_orgs_7d}</span>
          <span className="keel-meta">{plural(t.new_users_7d, "new login")}</span>
        </div>
      </section>
      <div className="app-columns">
        <section className="keel-stack">
          <h2 className="keel-panel__title">Newest organizations</h2>
          <table className="keel-table">
            <thead>
              <tr>
                <th scope="col">Organization</th>
                <th scope="col">People</th>
                <th scope="col">Last activity</th>
              </tr>
            </thead>
            <tbody>
              {orgs.slice(0, 8).map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link href={platformHref(`/orgs/${o.id}`)}>{o.name}</Link>
                    <br />
                    <span className="keel-meta">{o.domain ?? `/${o.slug}`}</span>
                  </td>
                  <td>{o.memberCount}</td>
                  <td className="keel-meta">{ago(o.lastActivityAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Link href={platformHref("/orgs")}>All organizations</Link>
        </section>
        <section className="keel-stack">
          <h2 className="keel-panel__title">Newest logins</h2>
          <ul className="keel-list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {users.map((u) => (
              <li key={u.id}>
                <strong>{u.name}</strong> <span className="keel-meta">{u.email}</span>
                <br />
                <span className="keel-meta">
                  {u.memberships.map((m) => m.name).join(", ") || "No organization"} · joined{" "}
                  {ago(u.createdAt)}
                </span>
              </li>
            ))}
          </ul>
          <Link href={platformHref("/users")}>All users</Link>
        </section>
      </div>
    </>
  );
}
