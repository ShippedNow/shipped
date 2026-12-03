import { listOrganizationsForPlatform } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { platformHref } from "@/lib/platform";
import { ago, day, plural } from "../format";
import { Search } from "../search";

export const metadata: Metadata = { title: "Organizations" };

export default async function OrganizationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; deleted?: string }>;
}) {
  const { q, deleted } = await searchParams;
  const orgs = await listOrganizationsForPlatform(getDb(), { q });
  return (
    <>
      <div className="keel-stack">
        <span className="keel-eyebrow">Master admin</span>
        <h1 className="app-title">Organizations</h1>
        <p className="app-status">
          {q
            ? `${plural(orgs.length, "organization")} match “${q}”.`
            : `${plural(orgs.length, "organization")}, newest first.`}
        </p>
        {deleted ? (
          <p className="keel-meta" role="status">
            The organization and everything in it were deleted.
          </p>
        ) : null}
      </div>
      <Search q={q} placeholder="Name, address or domain" />
      <table className="keel-table">
        <thead>
          <tr>
            <th scope="col">Organization</th>
            <th scope="col">Domain</th>
            <th scope="col">People</th>
            <th scope="col">Features</th>
            <th scope="col">Created</th>
            <th scope="col">Last activity</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {orgs.map((o) => (
            <tr key={o.id}>
              <td>
                <Link href={platformHref(`/orgs/${o.id}`)}>
                  <strong>{o.name}</strong>
                </Link>
                <br />
                <span className="keel-meta">/{o.slug}</span>
              </td>
              <td className="keel-meta">{o.domain ?? "none"}</td>
              <td>{o.memberCount}</td>
              <td>{o.featureCount}</td>
              <td className="keel-meta">{day(o.createdAt)}</td>
              <td className="keel-meta">{ago(o.lastActivityAt)}</td>
              <td>
                <span className={`platform-badge${o.suspendedAt ? " is-flagged" : ""}`}>
                  {o.suspendedAt ? "Suspended" : "Active"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
