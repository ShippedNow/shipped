import { LONG_TEXT_MAX, listFeatures, listProductGroups, TITLE_MAX } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SelectField, TextArea, TextField } from "@/components/forms";
import { PageHead } from "@/components/page-head";
import { getDb } from "@/lib/db";
import { groupOptions, initiativeOptions, peopleOptions, releaseOptions } from "@/lib/options";
import { requireOrganizationPage } from "@/lib/planning";
import { createFeatureAction } from "./actions";

export const metadata: Metadata = { title: "Features" };

type Search = Promise<{ group?: string; archived?: string }>;

export default async function FeaturesPage({ searchParams }: { searchParams: Search }) {
  const org = await requireOrganizationPage();
  const { group, archived } = await searchParams;
  const db = getDb();
  const groups = await listProductGroups(db);
  const selected = groups.find((g) => g.key === group?.toUpperCase());
  const includeArchived = archived === "1";
  const [features, groupOpts, initiativeOpts, releaseOpts, people] = await Promise.all([
    listFeatures(db, { productGroupId: selected?.id, includeArchived }),
    groupOptions(),
    initiativeOptions(),
    releaseOptions(),
    peopleOptions(),
  ]);

  return (
    <>
      <PageHead
        eyebrow={selected ? `${selected.key} · ${selected.name}` : "All product groups"}
        title="Features"
      >
        {features.length === 0
          ? "No features yet."
          : `${features.length} ${features.length === 1 ? "feature" : "features"}${includeArchived ? ", including archived ones" : ""}. Put a key like ${org.featureKeyPrefix}-142 in a branch name or pull request title to link the work to it.`}
      </PageHead>

      <div className="app-columns">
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
                    {groups.length === 0
                      ? "Add a product group under Admin first; every feature belongs to one."
                      : "Nothing matches. Add a feature with the form."}
                  </td>
                </tr>
              )}
              {features.map((f) => (
                <tr key={f.id} className={f.archivedAt ? "app-archived" : undefined}>
                  <td>
                    <span className="keel-key">{f.key}</span>
                  </td>
                  <td>
                    <Link href={`/features/${f.key}`}>{f.title}</Link>
                    {f.archivedAt ? " (archived)" : ""}
                  </td>
                  <td>
                    <span className="keel-key keel-key--quiet">{f.productGroupKey}</span>
                  </td>
                  <td>
                    {f.initiativeKey ? (
                      <Link href={`/initiatives/${f.initiativeKey}`}>{f.initiativeTitle}</Link>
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

        <section className="keel-panel">
          <h2 className="keel-panel__title">New feature</h2>
          {groupOpts.length === 0 ? (
            <p>Add a product group first. Every feature belongs to one.</p>
          ) : (
            <ActionForm action={createFeatureAction} submit="Create feature" pending="Creating">
              <TextField name="title" label="Title" maxLength={TITLE_MAX} required />
              <SelectField
                name="productGroupId"
                label="Product group"
                options={groupOpts}
                defaultValue={selected?.id}
                empty={selected ? undefined : "Choose a group"}
                required
              />
              <TextArea
                name="problem"
                label="Problem"
                hint="Who has it and why it matters."
                maxLength={LONG_TEXT_MAX}
              />
              <SelectField
                name="initiativeId"
                label="Initiative"
                options={initiativeOpts}
                empty="None"
              />
              <SelectField
                name="releaseId"
                label="Release"
                options={releaseOpts}
                empty="None"
                hint="Must be one of the feature's group's releases."
              />
              <SelectField name="ownerId" label="Owner" options={people} empty="Nobody" />
              <TextField name="targetDate" label="Target date" type="date" />
            </ActionForm>
          )}
        </section>
      </div>
    </>
  );
}
