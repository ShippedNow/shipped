import { listProductGroups, listReleases } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { requireOrg } from "@/lib/org";

export const metadata: Metadata = { title: "Releases" };

type Search = Promise<{ archived?: string }>;

export default async function ReleasesPage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Search;
}) {
  const { ctx, href } = await requireOrg(params);
  const includeArchived = (await searchParams).archived === "1";
  const [releases, groups] = await Promise.all([
    listReleases(ctx, { includeArchived }),
    listProductGroups(ctx),
  ]);

  return (
    <>
      <PageHead
        eyebrow="Plan"
        title="Releases"
        actions={
          groups.length > 0 && (
            <Link className="keel-btn keel-btn--primary" href={href("/releases/new")}>
              New release
            </Link>
          )
        }
      >
        {releases.length === 0
          ? "No releases yet. A release belongs to one product group; its actual date will come from evidence."
          : `${releases.length} ${releases.length === 1 ? "release" : "releases"}, soonest target first.`}
      </PageHead>
      <div className="keel-stack">
        <form className="app-filters" method="get">
          <label className="keel-choice" style={{ minHeight: 44 }}>
            <input type="checkbox" name="archived" value="1" defaultChecked={includeArchived} />
            Show archived
          </label>
          <button className="keel-btn" type="submit">
            Filter
          </button>
        </form>
        <table className="keel-table">
          <thead>
            <tr>
              <th scope="col">Release</th>
              <th scope="col">Group</th>
              <th scope="col">Features</th>
              <th scope="col">Target</th>
            </tr>
          </thead>
          <tbody>
            {releases.length === 0 && (
              <tr>
                <td colSpan={4} className="keel-table__empty">
                  {groups.length === 0 ? (
                    "Add a product group under Admin first; every release belongs to one."
                  ) : includeArchived ? (
                    "Nothing here yet."
                  ) : (
                    <>
                      No releases yet. <Link href={href("/releases/new")}>Add the first one</Link>.
                    </>
                  )}
                </td>
              </tr>
            )}
            {releases.map((r) => (
              <tr key={r.id} className={r.archivedAt ? "app-archived" : undefined}>
                <td>
                  <Link href={href(`/releases/${r.id}`)}>{r.name}</Link>
                  {r.archivedAt ? " (archived)" : ""}
                </td>
                <td>
                  <span className="keel-key keel-key--quiet">{r.productGroupKey}</span>
                </td>
                <td className="keel-meta">{r.featureCount}</td>
                <td className="keel-meta">{r.targetDate ?? "None"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
