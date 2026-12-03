import { type GoalRow, listGoals } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { requireOrg } from "@/lib/org";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ org: string }>;
}): Promise<Metadata> {
  return { title: (await requireOrg(params)).labels.goals };
}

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

export default async function GoalsPage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Search;
}) {
  const { ctx, labels, href } = await requireOrg(params);
  const includeArchived = (await searchParams).archived === "1";
  const goals = await listGoals(ctx, { includeArchived });
  const one = labels.goal.toLowerCase();
  const many = labels.goals.toLowerCase();
  const rows = tree(goals);

  return (
    <>
      <PageHead
        eyebrow="Strategy"
        title={labels.goals}
        actions={
          <Link className="keel-btn keel-btn--primary" href={href("/goals/new")}>
            New {one}
          </Link>
        }
      >
        {goals.length === 0
          ? `No ${many} yet. Company ${many} have no product group; a group's ${many} can sit under them.`
          : `${goals.length} ${goals.length === 1 ? one : many}. Initiatives say which ${many} they serve.`}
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
              <th scope="col">{labels.goal}</th>
              <th scope="col">Group</th>
              <th scope="col">Time frame</th>
              <th scope="col">Owner</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="keel-table__empty">
                  {includeArchived ? (
                    "Nothing here yet."
                  ) : (
                    <>
                      No {many} yet. <Link href={href("/goals/new")}>Add the first one</Link>.
                    </>
                  )}
                </td>
              </tr>
            )}
            {rows.map(({ goal: g, depth }) => (
              <tr key={g.id} className={g.archivedAt ? "app-archived" : undefined}>
                <td style={{ paddingLeft: 12 + depth * 20 }}>
                  {depth > 0 && <span className="keel-meta">└ </span>}
                  <Link href={href(`/goals/${g.id}`)}>{g.title}</Link>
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
    </>
  );
}
