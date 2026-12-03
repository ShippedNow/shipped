import { type GoalRow, listGoals, TIME_FRAME_MAX, TITLE_MAX } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SelectField, TextField } from "@/components/forms";
import { PageHead } from "@/components/page-head";
import { getDb } from "@/lib/db";
import { goalOptions, groupOptions, peopleOptions } from "@/lib/options";
import { requireOrganizationPage } from "@/lib/planning";
import { createGoalAction } from "./actions";

export const metadata: Metadata = { title: "Goals" };

/** Goals in tree order: each parent followed by its children, with their depth. */
function tree(goals: GoalRow[]): { goal: GoalRow; depth: number }[] {
  const ids = new Set(goals.map((g) => g.id));
  const children = new Map<string, GoalRow[]>();
  const roots: GoalRow[] = [];
  for (const g of goals) {
    if (g.parentGoalId && ids.has(g.parentGoalId)) {
      const list = children.get(g.parentGoalId) ?? [];
      list.push(g);
      children.set(g.parentGoalId, list);
    } else roots.push(g);
  }
  // Company goals first, then by product group.
  roots.sort(
    (a, b) =>
      (a.productGroupKey ?? "").localeCompare(b.productGroupKey ?? "") ||
      a.title.localeCompare(b.title),
  );
  const out: { goal: GoalRow; depth: number }[] = [];
  const walk = (g: GoalRow, depth: number) => {
    out.push({ goal: g, depth });
    for (const c of children.get(g.id) ?? []) walk(c, depth + 1);
  };
  for (const r of roots) walk(r, 0);
  return out;
}

type Search = Promise<{ archived?: string }>;

export default async function GoalsPage({ searchParams }: { searchParams: Search }) {
  await requireOrganizationPage();
  const includeArchived = (await searchParams).archived === "1";
  const [goals, groups, parents, people] = await Promise.all([
    listGoals(getDb(), { includeArchived }),
    groupOptions(),
    goalOptions(),
    peopleOptions(),
  ]);
  const rows = tree(goals);

  return (
    <>
      <PageHead eyebrow="Strategy" title="Goals">
        {goals.length === 0
          ? "No goals yet. Company goals have no product group; group goals can sit under them."
          : `${goals.length} ${goals.length === 1 ? "goal" : "goals"}. Initiatives say which goals they serve.`}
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
                <th scope="col">Goal</th>
                <th scope="col">Group</th>
                <th scope="col">Time frame</th>
                <th scope="col">Owner</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="keel-table__empty">
                    Nothing here yet.
                  </td>
                </tr>
              )}
              {rows.map(({ goal: g, depth }) => (
                <tr key={g.id} className={g.archivedAt ? "app-archived" : undefined}>
                  <td style={{ paddingLeft: 12 + depth * 20 }}>
                    {depth > 0 && <span className="keel-meta">└ </span>}
                    <Link href={`/goals/${g.id}`}>{g.title}</Link>
                    {g.archivedAt ? " (archived)" : ""}
                  </td>
                  <td>
                    {g.productGroupKey ? (
                      <span className="keel-key keel-key--quiet">{g.productGroupKey}</span>
                    ) : (
                      <span className="keel-meta">Company</span>
                    )}
                  </td>
                  <td className="keel-meta">{g.timeFrame ?? "None"}</td>
                  <td>{g.ownerName ?? <span className="keel-meta">Nobody</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <section className="keel-panel">
          <h2 className="keel-panel__title">New goal</h2>
          <ActionForm
            action={createGoalAction}
            submit="Create goal"
            pending="Creating"
            resetOnSuccess
          >
            <TextField name="title" label="Title" maxLength={TITLE_MAX} required />
            <SelectField
              name="productGroupId"
              label="Product group"
              options={groups}
              empty="None (company goal)"
            />
            <SelectField name="parentGoalId" label="Under goal" options={parents} empty="None" />
            <div className="app-form-row">
              <TextField
                name="timeFrame"
                label="Time frame"
                placeholder="FY27"
                maxLength={TIME_FRAME_MAX}
              />
              <SelectField name="ownerId" label="Owner" options={people} empty="Nobody" />
            </div>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
