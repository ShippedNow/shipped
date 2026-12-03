import { listInitiatives } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { getDb } from "@/lib/db";
import { getLabels } from "@/lib/labels";
import { requireOrganizationPage } from "@/lib/planning";

export const metadata: Metadata = { title: "Initiatives" };

type Search = Promise<{ archived?: string }>;

export default async function InitiativesPage({ searchParams }: { searchParams: Search }) {
  await requireOrganizationPage();
  const includeArchived = (await searchParams).archived === "1";
  const [initiatives, labels] = await Promise.all([
    listInitiatives(getDb(), { includeArchived }),
    getLabels(),
  ]);

  return (
    <>
      <PageHead
        eyebrow="Portfolio"
        title="Initiatives"
        actions={
          <Link className="keel-btn keel-btn--primary" href="/initiatives/new">
            New initiative
          </Link>
        }
      >
        {initiatives.length === 0
          ? `No initiatives yet. An initiative groups features, often across product groups, toward one or more ${labels.goals.toLowerCase()}.`
          : `${initiatives.length} ${initiatives.length === 1 ? "initiative" : "initiatives"}, soonest target first.`}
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
              <th scope="col">Key</th>
              <th scope="col">Initiative</th>
              <th scope="col">Lead group</th>
              <th scope="col">Owner</th>
              <th scope="col">Features</th>
              <th scope="col">Target</th>
            </tr>
          </thead>
          <tbody>
            {initiatives.length === 0 && (
              <tr>
                <td colSpan={6} className="keel-table__empty">
                  {includeArchived ? (
                    "Nothing here yet."
                  ) : (
                    <>
                      No initiatives yet. <Link href="/initiatives/new">Add the first one</Link>.
                    </>
                  )}
                </td>
              </tr>
            )}
            {initiatives.map((i) => (
              <tr key={i.id} className={i.archivedAt ? "app-archived" : undefined}>
                <td>
                  <span className="keel-key">{i.key}</span>
                </td>
                <td>
                  <Link href={`/initiatives/${i.key}`}>{i.title}</Link>
                  {i.archivedAt ? " (archived)" : ""}
                </td>
                <td>
                  {i.leadGroupKey ? (
                    <span className="keel-key keel-key--quiet">{i.leadGroupKey}</span>
                  ) : (
                    <span className="keel-meta">None</span>
                  )}
                </td>
                <td>{i.ownerName ?? <span className="keel-meta">Nobody</span>}</td>
                <td className="keel-meta">{i.featureCount}</td>
                <td className="keel-meta">
                  {i.targetStart || i.targetEnd
                    ? `${i.targetStart ?? "…"} to ${i.targetEnd ?? "…"}`
                    : "None"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
