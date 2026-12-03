import {
  getHistory,
  getInitiativeByKey,
  LONG_TEXT_MAX,
  listFeatures,
  listInitiativeGoalIds,
  TITLE_MAX,
} from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ActionForm,
  ButtonForm,
  CheckboxList,
  SelectField,
  TextArea,
  TextField,
} from "@/components/forms";
import { History } from "@/components/history";
import { PageHead } from "@/components/page-head";
import { goalOptions, groupOptions, peopleOptions } from "@/lib/options";
import { requireOrg } from "@/lib/org";
import { updateInitiativeAction } from "../actions";

type Params = Promise<{ org: string; key: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return { title: decodeURIComponent((await params).key).toUpperCase() };
}

export default async function InitiativePage({ params }: { params: Params }) {
  const { ctx, labels, href } = await requireOrg(params);
  const key = decodeURIComponent((await params).key);
  const ini = await getInitiativeByKey(ctx, key);
  if (!ini) notFound();
  if (ini.key !== key) redirect(href(`/initiatives/${ini.key}`));

  const [features, goalIds, history, groups, people] = await Promise.all([
    listFeatures(ctx, { initiativeId: ini.id }),
    listInitiativeGoalIds(ctx, ini.id),
    getHistory(ctx, "initiative", ini.id),
    groupOptions(ctx, {
      value: ini.leadGroupId,
      label: `${ini.leadGroupKey} · ${ini.leadGroupName}`,
    }),
    peopleOptions(ctx),
  ]);
  const goals = await goalOptions(ctx, { keep: goalIds });
  const archived = ini.archivedAt !== null;
  const groupsInvolved = new Set(features.map((f) => f.productGroupKey));

  return (
    <>
      <PageHead
        eyebrow={
          <>
            <span className="keel-key">{ini.key}</span> · Initiative
          </>
        }
        title={ini.title}
        actions={
          !archived && (
            <Link
              className="keel-btn keel-btn--primary"
              href={href(`/features/new?initiative=${ini.key}`)}
            >
              Add feature
            </Link>
          )
        }
      >
        {archived
          ? "Archived. Its features keep their link to it."
          : `${features.length} ${features.length === 1 ? "feature" : "features"} across ${groupsInvolved.size} ${groupsInvolved.size === 1 ? "product group" : "product groups"}.`}
      </PageHead>

      <div className="app-columns">
        <div className="keel-stack">
          <table className="keel-table">
            <thead>
              <tr>
                <th scope="col">Key</th>
                <th scope="col">Feature</th>
                <th scope="col">Group</th>
                <th scope="col">Owner</th>
                <th scope="col">Target</th>
              </tr>
            </thead>
            <tbody>
              {features.length === 0 && (
                <tr>
                  <td colSpan={5} className="keel-table__empty">
                    {archived ? (
                      "No features."
                    ) : (
                      <>
                        No features yet.{" "}
                        <Link href={href(`/features/new?initiative=${ini.key}`)}>
                          Add the first one
                        </Link>
                        , or pick this initiative on an existing feature.
                      </>
                    )}
                  </td>
                </tr>
              )}
              {features.map((f) => (
                <tr key={f.id}>
                  <td>
                    <span className="keel-key">{f.key}</span>
                  </td>
                  <td>
                    <Link href={href(`/features/${f.key}`)}>{f.title}</Link>
                  </td>
                  <td>
                    <span className="keel-key keel-key--quiet">{f.productGroupKey}</span>
                  </td>
                  <td>{f.ownerName ?? <span className="keel-meta">Nobody</span>}</td>
                  <td className="keel-meta">{f.targetDate ?? "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <section className="keel-panel">
            <h2 className="keel-panel__title">Details</h2>
            <ActionForm action={updateInitiativeAction} submit="Save changes" pending="Saving">
              <input type="hidden" name="id" value={ini.id} />
              <input type="hidden" name="version" value={ini.version} />
              <input type="hidden" name="goalsShown" value="1" />
              <TextField
                name="title"
                label="Title"
                defaultValue={ini.title}
                maxLength={TITLE_MAX}
                required
              />
              <TextArea
                name="description"
                label="Description"
                defaultValue={ini.description}
                maxLength={LONG_TEXT_MAX}
              />
              <div className="app-form-row">
                <SelectField
                  name="leadGroupId"
                  label="Lead group"
                  options={groups}
                  defaultValue={ini.leadGroupId}
                  empty="None"
                />
                <SelectField
                  name="ownerId"
                  label="Owner"
                  options={people}
                  defaultValue={ini.ownerId}
                  empty="Nobody"
                />
                <TextField
                  name="targetStart"
                  label="Target start"
                  type="date"
                  defaultValue={ini.targetStart}
                />
                <TextField
                  name="targetEnd"
                  label="Target end"
                  type="date"
                  defaultValue={ini.targetEnd}
                />
              </div>
              <CheckboxList
                name="goalIds"
                label={`${labels.goals} it serves`}
                options={goals}
                defaultValue={goalIds}
                hint={`No ${labels.goals.toLowerCase()} yet.`}
              />
            </ActionForm>
          </section>
        </div>

        <section className="keel-panel">
          <div className="keel-row">
            <h2 className="keel-panel__title">History</h2>
            <ButtonForm
              action={updateInitiativeAction}
              label={archived ? "Restore" : "Archive"}
              pending={archived ? "Restoring" : "Archiving"}
              hidden={{ id: ini.id, version: ini.version, archived: archived ? "false" : "true" }}
            />
          </div>
          <History entries={history} />
        </section>
      </div>
    </>
  );
}
