import { getHistory, getRelease, listFeatures, NAME_MAX } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, ButtonForm, SelectField, TextField } from "@/components/forms";
import { History } from "@/components/history";
import { PageHead } from "@/components/page-head";
import { getDb } from "@/lib/db";
import { groupOptions } from "@/lib/options";
import { requireOrganizationPage } from "@/lib/planning";
import { updateReleaseAction } from "../actions";

export const metadata: Metadata = { title: "Release" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ReleasePage({ params }: { params: Promise<{ id: string }> }) {
  await requireOrganizationPage();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = getDb();
  const release = await getRelease(db, id);
  if (!release) notFound();
  const [features, history, groups] = await Promise.all([
    listFeatures(db, { releaseId: release.id }),
    getHistory(db, "release", release.id),
    groupOptions({
      value: release.productGroupId,
      label: `${release.productGroupKey} · ${release.productGroupName}`,
    }),
  ]);
  const archived = release.archivedAt !== null;

  return (
    <>
      <PageHead
        eyebrow={
          <>
            Release ·{" "}
            <Link href={`/features?group=${release.productGroupKey}`}>
              {release.productGroupName}
            </Link>
          </>
        }
        title={release.name}
        actions={
          !archived && (
            <Link
              className="keel-btn keel-btn--primary"
              href={`/features/new?release=${release.id}`}
            >
              Add feature
            </Link>
          )
        }
      >
        {archived
          ? "Archived. Features already in it keep it; no new feature can pick it."
          : `${features.length} ${features.length === 1 ? "feature" : "features"}${release.targetDate ? `, targeting ${release.targetDate}` : ", no target date"}. The actual date will come from evidence.`}
      </PageHead>
      <div className="app-columns">
        <div className="keel-stack">
          <table className="keel-table">
            <thead>
              <tr>
                <th scope="col">Key</th>
                <th scope="col">Feature</th>
                <th scope="col">Owner</th>
                <th scope="col">Target</th>
              </tr>
            </thead>
            <tbody>
              {features.length === 0 && (
                <tr>
                  <td colSpan={4} className="keel-table__empty">
                    {archived ? (
                      "No features."
                    ) : (
                      <>
                        No features yet.{" "}
                        <Link href={`/features/new?release=${release.id}`}>Add one</Link>, or pick
                        this release on an existing feature.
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
                    <Link href={`/features/${f.key}`}>{f.title}</Link>
                  </td>
                  <td>{f.ownerName ?? <span className="keel-meta">Nobody</span>}</td>
                  <td className="keel-meta">{f.targetDate ?? "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <section className="keel-panel">
            <h2 className="keel-panel__title">Details</h2>
            <ActionForm action={updateReleaseAction} submit="Save changes" pending="Saving">
              <input type="hidden" name="id" value={release.id} />
              <input type="hidden" name="version" value={release.version} />
              <div className="app-form-row">
                <TextField
                  name="name"
                  label="Name"
                  defaultValue={release.name}
                  maxLength={NAME_MAX}
                  required
                />
                <SelectField
                  name="productGroupId"
                  label="Product group"
                  options={groups}
                  defaultValue={release.productGroupId}
                  required
                />
                <TextField
                  name="targetDate"
                  label="Target date"
                  type="date"
                  defaultValue={release.targetDate}
                />
              </div>
            </ActionForm>
          </section>
        </div>
        <section className="keel-panel">
          <div className="keel-row">
            <h2 className="keel-panel__title">History</h2>
            <ButtonForm
              action={updateReleaseAction}
              label={archived ? "Restore" : "Archive"}
              pending={archived ? "Restoring" : "Archiving"}
              hidden={{
                id: release.id,
                version: release.version,
                archived: archived ? "false" : "true",
              }}
            />
          </div>
          <History entries={history} />
        </section>
      </div>
    </>
  );
}
