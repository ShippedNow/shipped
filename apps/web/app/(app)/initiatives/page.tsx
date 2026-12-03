import { LONG_TEXT_MAX, listInitiatives, TITLE_MAX } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, CheckboxList, SelectField, TextArea, TextField } from "@/components/forms";
import { PageHead } from "@/components/page-head";
import { getDb } from "@/lib/db";
import { goalOptions, groupOptions, peopleOptions } from "@/lib/options";
import { requireOrganizationPage } from "@/lib/planning";
import { createInitiativeAction } from "./actions";

export const metadata: Metadata = { title: "Initiatives" };

type Search = Promise<{ archived?: string }>;

export default async function InitiativesPage({ searchParams }: { searchParams: Search }) {
  await requireOrganizationPage();
  const includeArchived = (await searchParams).archived === "1";
  const [initiatives, groups, goals, people] = await Promise.all([
    listInitiatives(getDb(), { includeArchived }),
    groupOptions(),
    goalOptions(),
    peopleOptions(),
  ]);

  return (
    <>
      <PageHead eyebrow="Portfolio" title="Initiatives">
        {initiatives.length === 0
          ? "No initiatives yet. An initiative groups features, often across product groups, toward one or more goals."
          : `${initiatives.length} ${initiatives.length === 1 ? "initiative" : "initiatives"}, soonest target first.`}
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
                    Nothing here yet.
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

        <section className="keel-panel">
          <h2 className="keel-panel__title">New initiative</h2>
          <ActionForm action={createInitiativeAction} submit="Create initiative" pending="Creating">
            <TextField name="title" label="Title" maxLength={TITLE_MAX} required />
            <TextArea name="description" label="Description" maxLength={LONG_TEXT_MAX} />
            <SelectField name="leadGroupId" label="Lead group" options={groups} empty="None" />
            <SelectField name="ownerId" label="Owner" options={people} empty="Nobody" />
            <div className="app-form-row">
              <TextField name="targetStart" label="Target start" type="date" />
              <TextField name="targetEnd" label="Target end" type="date" />
            </div>
            <CheckboxList
              name="goalIds"
              label="Goals it serves"
              options={goals}
              hint="No goals yet."
            />
          </ActionForm>
        </section>
      </div>
    </>
  );
}
