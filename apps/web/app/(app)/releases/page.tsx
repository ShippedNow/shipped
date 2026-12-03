import { listReleases, NAME_MAX } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SelectField, TextField } from "@/components/forms";
import { PageHead } from "@/components/page-head";
import { getDb } from "@/lib/db";
import { groupOptions } from "@/lib/options";
import { requireOrganizationPage } from "@/lib/planning";
import { createReleaseAction } from "./actions";

export const metadata: Metadata = { title: "Releases" };

type Search = Promise<{ archived?: string }>;

export default async function ReleasesPage({ searchParams }: { searchParams: Search }) {
  await requireOrganizationPage();
  const includeArchived = (await searchParams).archived === "1";
  const [releases, groups] = await Promise.all([
    listReleases(getDb(), { includeArchived }),
    groupOptions(),
  ]);

  return (
    <>
      <PageHead eyebrow="Plan" title="Releases">
        {releases.length === 0
          ? "No releases yet. A release belongs to one product group; its actual date will come from evidence."
          : `${releases.length} ${releases.length === 1 ? "release" : "releases"}, soonest target first.`}
      </PageHead>
      <div className="app-columns">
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
                    Nothing here yet.
                  </td>
                </tr>
              )}
              {releases.map((r) => (
                <tr key={r.id} className={r.archivedAt ? "app-archived" : undefined}>
                  <td>
                    <Link href={`/releases/${r.id}`}>{r.name}</Link>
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
        <section className="keel-panel">
          <h2 className="keel-panel__title">New release</h2>
          {groups.length === 0 ? (
            <p>Add a product group first. Every release belongs to one.</p>
          ) : (
            <ActionForm
              action={createReleaseAction}
              submit="Create release"
              pending="Creating"
              resetOnSuccess
            >
              <TextField
                name="name"
                label="Name"
                placeholder="2027.1"
                maxLength={NAME_MAX}
                required
              />
              <SelectField
                name="productGroupId"
                label="Product group"
                options={groups}
                empty="Choose a group"
                required
              />
              <TextField name="targetDate" label="Target date" type="date" />
            </ActionForm>
          )}
        </section>
      </div>
    </>
  );
}
