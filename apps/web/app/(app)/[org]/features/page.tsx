import { listFeatures, listProductGroups } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { requireOrg } from "@/lib/org";

export const metadata: Metadata = { title: "Features" };

type Search = Promise<{ group?: string; archived?: string }>;

export default async function FeaturesPage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Search;
}) {
  const { ctx, org, href } = await requireOrg(params);
  const { group, archived } = await searchParams;
  const groups = await listProductGroups(ctx);
  const selected = groups.find((g) => g.key === group?.toUpperCase());
  const includeArchived = archived === "1";
  const features = await listFeatures(ctx, { productGroupId: selected?.id, includeArchived });
  // The group filter carries into New feature, so it starts in the group being looked at.
  const newHref = href(selected ? `/features/new?group=${selected.key}` : "/features/new");

  return (
    <>
      <PageHead
        eyebrow={selected ? `${selected.key} · ${selected.name}` : "All product groups"}
        title="Features"
        actions={
          groups.length > 0 && (
            <Link className="keel-btn keel-btn--primary" href={newHref}>
              New feature
            </Link>
          )
        }
      >
        {features.length === 0
          ? "No features yet."
          : `${features.length} ${features.length === 1 ? "feature" : "features"}${includeArchived ? ", including archived ones" : ""}. Put a key like ${org.featureKeyPrefix}-142 in a branch name or pull request title to link the work to it.`}
      </PageHead>

      <div className="keel-stack">
        <form className="app-filters" method="get">
          <label className="keel-field">
            <span className="keel-field__label">Product group</span>
            <select className="keel-input" name="group" defaultValue={selected?.key ?? ""}>
              <option value="">All groups</option>
              {groups.map((g) => (
                <option key={g.id} value={g.key}>
                  {g.key} · {g.name}
                </option>
              ))}
            </select>
          </label>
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
              <th scope="col">Key</th>
              <th scope="col">Feature</th>
              <th scope="col">Group</th>
              <th scope="col">Initiative</th>
              <th scope="col">Release</th>
              <th scope="col">Owner</th>
              <th scope="col">Target</th>
            </tr>
          </thead>
          <tbody>
            {features.length === 0 && (
              <tr>
                <td colSpan={7} className="keel-table__empty">
                  {groups.length === 0 ? (
                    "Add a product group under Admin first; every feature belongs to one."
                  ) : includeArchived || selected ? (
                    "Nothing matches these filters."
                  ) : (
                    <>
                      No features yet. <Link href={newHref}>Add the first one</Link>.
                    </>
                  )}
                </td>
              </tr>
            )}
            {features.map((f) => (
              <tr key={f.id} className={f.archivedAt ? "app-archived" : undefined}>
                <td>
                  <span className="keel-key">{f.key}</span>
                </td>
                <td>
                  <Link href={href(`/features/${f.key}`)}>{f.title}</Link>
                  {f.archivedAt ? " (archived)" : ""}
                </td>
                <td>
                  <span className="keel-key keel-key--quiet">{f.productGroupKey}</span>
                </td>
                <td>
                  {f.initiativeKey ? (
                    <Link href={href(`/initiatives/${f.initiativeKey}`)}>{f.initiativeTitle}</Link>
                  ) : (
                    <span className="keel-meta">None</span>
                  )}
                </td>
                <td>{f.releaseName ?? <span className="keel-meta">None</span>}</td>
                <td>{f.ownerName ?? <span className="keel-meta">Nobody</span>}</td>
                <td className="keel-meta">{f.targetDate ?? "None"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
