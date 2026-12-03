import {
  getFeatureByKey,
  getHistory,
  LONG_TEXT_MAX,
  listDependencies,
  NOTE_MAX,
  TITLE_MAX,
} from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm, ButtonForm, SelectField, TextArea, TextField } from "@/components/forms";
import { History } from "@/components/history";
import { PageHead } from "@/components/page-head";
import { getDb } from "@/lib/db";
import { groupOptions, initiativeOptions, peopleOptions, releaseOptions } from "@/lib/options";
import { requireOrganizationPage } from "@/lib/planning";
import { addDependencyAction, removeDependencyAction, updateFeatureAction } from "../actions";

type Params = Promise<{ key: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { key } = await params;
  return { title: decodeURIComponent(key).toUpperCase() };
}

const DIRECTION = { blocks: "Blocks", blocked_by: "Blocked by", relates: "Relates to" } as const;

export default async function FeaturePage({ params }: { params: Params }) {
  await requireOrganizationPage();
  const key = decodeURIComponent((await params).key);
  const db = getDb();
  const feature = await getFeatureByKey(db, key);
  if (!feature) notFound();
  // An alias (an Aha reference, say) or a lower-case key goes to the canonical address.
  if (feature.key !== key) redirect(`/features/${feature.key}`);

  const [deps, history, groupOpts, initiativeOpts, releaseOpts, people] = await Promise.all([
    listDependencies(db, feature.id),
    getHistory(db, "feature", feature.id),
    groupOptions({
      value: feature.productGroupId,
      label: `${feature.productGroupKey} · ${feature.productGroupName}`,
    }),
    initiativeOptions({
      value: feature.initiativeId,
      label: `${feature.initiativeKey} · ${feature.initiativeTitle}`,
    }),
    releaseOptions({
      value: feature.releaseId,
      label: `${feature.productGroupKey} · ${feature.releaseName}`,
    }),
    peopleOptions(),
  ]);
  const archived = feature.archivedAt !== null;

  return (
    <>
      <PageHead
        eyebrow={
          <>
            <span className="keel-key">{feature.key}</span> ·{" "}
            <Link href={`/features?group=${feature.productGroupKey}`}>
              {feature.productGroupName}
            </Link>
            {feature.initiativeKey && (
              <>
                {" · "}
                <Link href={`/initiatives/${feature.initiativeKey}`}>
                  {feature.initiativeTitle}
                </Link>
              </>
            )}
          </>
        }
        title={feature.title}
      >
        {archived
          ? "Archived. It stays readable and keeps its key; restore it to plan with it again."
          : "Its state will come from linked evidence once the connectors land; nothing here sets it by hand."}
      </PageHead>

      <div className="app-columns">
        <section className="keel-panel">
          <h2 className="keel-panel__title">Details</h2>
          <ActionForm action={updateFeatureAction} submit="Save changes" pending="Saving">
            <input type="hidden" name="id" value={feature.id} />
            <input type="hidden" name="version" value={feature.version} />
            <TextField
              name="title"
              label="Title"
              defaultValue={feature.title}
              maxLength={TITLE_MAX}
              required
            />
            <TextArea
              name="problem"
              label="Problem"
              defaultValue={feature.problem}
              maxLength={LONG_TEXT_MAX}
            />
            <div className="app-form-row">
              <SelectField
                name="productGroupId"
                label="Product group"
                options={groupOpts}
                defaultValue={feature.productGroupId}
                required
              />
              <SelectField
                name="initiativeId"
                label="Initiative"
                options={initiativeOpts}
                defaultValue={feature.initiativeId}
                empty="None"
              />
            </div>
            <div className="app-form-row">
              <SelectField
                name="releaseId"
                label="Release"
                options={releaseOpts}
                defaultValue={feature.releaseId}
                empty="None"
              />
              <SelectField
                name="ownerId"
                label="Owner"
                options={people}
                defaultValue={feature.ownerId}
                empty="Nobody"
              />
              <TextField
                name="targetDate"
                label="Target date"
                type="date"
                defaultValue={feature.targetDate}
              />
            </div>
          </ActionForm>
        </section>

        <div className="keel-stack">
          <section className="keel-panel">
            <h2 className="keel-panel__title">Dependencies</h2>
            {deps.length === 0 ? (
              <p>None.</p>
            ) : (
              <ul className="app-history">
                {deps.map((d) => (
                  <li key={d.id}>
                    <span className="keel-row">
                      <span>
                        {DIRECTION[d.direction]}{" "}
                        <Link href={`/features/${d.other.key}`} className="keel-key">
                          {d.other.key}
                        </Link>{" "}
                        {d.other.title}
                        {d.other.archived ? " (archived)" : ""}
                      </span>
                      <ButtonForm
                        action={removeDependencyAction}
                        label="Remove"
                        pending="Removing"
                        hidden={{ featureId: feature.id, dependencyId: d.id }}
                      />
                    </span>
                    {d.note && <span className="keel-meta">{d.note}</span>}
                  </li>
                ))}
              </ul>
            )}
            {!archived && (
              <ActionForm
                action={addDependencyAction}
                submit="Add dependency"
                pending="Adding"
                quiet
                resetOnSuccess
              >
                <input type="hidden" name="featureId" value={feature.id} />
                <div className="app-form-row">
                  <SelectField
                    name="direction"
                    label="This feature"
                    defaultValue="blocked_by"
                    options={[
                      { value: "blocked_by", label: "is blocked by" },
                      { value: "blocks", label: "blocks" },
                      { value: "relates", label: "relates to" },
                    ]}
                  />
                  <TextField
                    name="otherKey"
                    label="Feature key"
                    placeholder={feature.key.replace(/\d+$/, "…")}
                    mono
                    required
                  />
                </div>
                <TextField name="note" label="Note" maxLength={NOTE_MAX} />
              </ActionForm>
            )}
          </section>

          <section className="keel-panel">
            <div className="keel-row">
              <h2 className="keel-panel__title">History</h2>
              <ButtonForm
                action={updateFeatureAction}
                label={archived ? "Restore" : "Archive"}
                pending={archived ? "Restoring" : "Archiving"}
                hidden={{
                  id: feature.id,
                  version: feature.version,
                  archived: archived ? "false" : "true",
                }}
              />
            </div>
            <History entries={history} />
          </section>
        </div>
      </div>
    </>
  );
}
