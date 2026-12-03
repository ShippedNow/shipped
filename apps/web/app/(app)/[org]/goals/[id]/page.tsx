import { getGoal, getHistory, listInitiatives, TIME_FRAME_MAX, TITLE_MAX } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, ButtonForm, SelectField, TextField } from "@/components/forms";
import { History } from "@/components/history";
import { PageHead } from "@/components/page-head";
import { goalOptions, groupOptions, peopleOptions } from "@/lib/options";
import { requireOrg } from "@/lib/org";
import { updateGoalAction } from "../actions";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ org: string }>;
}): Promise<Metadata> {
  return { title: (await requireOrg(params)).labels.goal };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function GoalPage({
  params,
}: {
  params: Promise<{ org: string; id: string }>;
}) {
  const { ctx, labels, href } = await requireOrg(params);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const goal = await getGoal(ctx, id);
  if (!goal) notFound();
  const parent = goal.parentGoalId ? await getGoal(ctx, goal.parentGoalId) : null;
  const [initiatives, history, groups, parents, people] = await Promise.all([
    listInitiatives(ctx, { goalId: goal.id }),
    getHistory(ctx, "goal", goal.id),
    groupOptions(ctx, {
      value: goal.productGroupId,
      label: `${goal.productGroupKey} · ${goal.productGroupName}`,
    }),
    goalOptions(ctx, { exclude: goal.id, keep: [goal.parentGoalId] }),
    peopleOptions(ctx),
  ]);
  const archived = goal.archivedAt !== null;
  const one = labels.goal.toLowerCase();
  const groupParam = goal.productGroupKey ? `&group=${goal.productGroupKey}` : "";

  return (
    <>
      <PageHead
        eyebrow={
          <>
            {goal.productGroupName ? `${goal.productGroupName} ${one}` : `Company ${one}`}
            {parent && (
              <>
                {" · under "}
                <Link href={href(`/goals/${parent.id}`)}>{parent.title}</Link>
              </>
            )}
          </>
        }
        title={goal.title}
        actions={
          !archived && (
            <>
              <Link
                className="keel-btn keel-btn--primary"
                href={href(`/initiatives/new?goal=${goal.id}`)}
              >
                Add initiative
              </Link>
              <Link className="keel-btn" href={href(`/goals/new?parent=${goal.id}${groupParam}`)}>
                Add {one} under this
              </Link>
            </>
          )
        }
      >
        {archived
          ? "Archived."
          : `${initiatives.length} ${initiatives.length === 1 ? "initiative serves" : "initiatives serve"} this ${one}${goal.timeFrame ? ` in ${goal.timeFrame}` : ""}.`}
      </PageHead>
      <div className="app-columns">
        <div className="keel-stack">
          <table className="keel-table">
            <thead>
              <tr>
                <th scope="col">Key</th>
                <th scope="col">Initiative</th>
                <th scope="col">Features</th>
                <th scope="col">Target end</th>
              </tr>
            </thead>
            <tbody>
              {initiatives.length === 0 && (
                <tr>
                  <td colSpan={4} className="keel-table__empty">
                    {archived ? (
                      "No initiatives."
                    ) : (
                      <>
                        No initiatives yet.{" "}
                        <Link href={href(`/initiatives/new?goal=${goal.id}`)}>
                          Add one for this {one}
                        </Link>
                        , or tick it on an existing initiative.
                      </>
                    )}
                  </td>
                </tr>
              )}
              {initiatives.map((i) => (
                <tr key={i.id}>
                  <td>
                    <span className="keel-key">{i.key}</span>
                  </td>
                  <td>
                    <Link href={href(`/initiatives/${i.key}`)}>{i.title}</Link>
                  </td>
                  <td className="keel-meta">{i.featureCount}</td>
                  <td className="keel-meta">{i.targetEnd ?? "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <section className="keel-panel">
            <h2 className="keel-panel__title">Details</h2>
            <ActionForm action={updateGoalAction} submit="Save changes" pending="Saving">
              <input type="hidden" name="id" value={goal.id} />
              <input type="hidden" name="version" value={goal.version} />
              <TextField
                name="title"
                label="Title"
                defaultValue={goal.title}
                maxLength={TITLE_MAX}
                required
              />
              <div className="app-form-row">
                <SelectField
                  name="productGroupId"
                  label="Product group"
                  options={groups}
                  defaultValue={goal.productGroupId}
                  empty={`None (company ${one})`}
                />
                <SelectField
                  name="parentGoalId"
                  label={`Under ${one}`}
                  options={parents}
                  defaultValue={goal.parentGoalId}
                  empty="None"
                />
                <TextField
                  name="timeFrame"
                  label="Time frame"
                  defaultValue={goal.timeFrame}
                  maxLength={TIME_FRAME_MAX}
                />
                <SelectField
                  name="ownerId"
                  label="Owner"
                  options={people}
                  defaultValue={goal.ownerId}
                  empty="Nobody"
                />
              </div>
            </ActionForm>
          </section>
        </div>
        <section className="keel-panel">
          <div className="keel-row">
            <h2 className="keel-panel__title">History</h2>
            <ButtonForm
              action={updateGoalAction}
              label={archived ? "Restore" : "Archive"}
              pending={archived ? "Restoring" : "Archiving"}
              hidden={{ id: goal.id, version: goal.version, archived: archived ? "false" : "true" }}
            />
          </div>
          <History entries={history} />
        </section>
      </div>
    </>
  );
}
