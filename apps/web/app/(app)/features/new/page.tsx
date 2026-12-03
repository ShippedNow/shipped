import {
  getInitiativeByKey,
  getRelease,
  LONG_TEXT_MAX,
  listProductGroups,
  TITLE_MAX,
} from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SelectField, TextArea, TextField } from "@/components/forms";
import { PageHead } from "@/components/page-head";
import { getDb } from "@/lib/db";
import {
  groupOptions,
  idParam,
  initiativeOptions,
  param,
  peopleOptions,
  releaseOptions,
  type SearchParams,
} from "@/lib/options";
import { requireOrganizationPage } from "@/lib/planning";
import { requireSession } from "@/lib/session";
import { createFeatureAction } from "../actions";

export const metadata: Metadata = { title: "New feature" };

// Reached from the features list (?group=PLAT), an initiative (?initiative=SHP-I3) or a release
// (?release=<id>). Whatever it came from is filled in, and Cancel goes back there.
export default async function NewFeaturePage({ searchParams }: { searchParams: SearchParams }) {
  const org = await requireOrganizationPage();
  const { user } = await requireSession();
  const q = await searchParams;
  const db = getDb();

  const groupKey = param(q.group)?.toUpperCase();
  const initiativeKey = param(q.initiative);
  const releaseId = idParam(q.release);
  const [groups, initiative, release] = await Promise.all([
    listProductGroups(db),
    initiativeKey ? getInitiativeByKey(db, initiativeKey) : null,
    releaseId ? getRelease(db, releaseId) : null,
  ]);
  // Only offer context that can still be picked: archived items are not choices for new work.
  const ini = initiative && !initiative.archivedAt ? initiative : null;
  const rel = release && !release.archivedAt ? release : null;
  // A release fixes the group, since a feature can only be in its own group's releases.
  const groupId =
    rel?.productGroupId ??
    groups.find((g) => g.key === groupKey)?.id ??
    ini?.leadGroupId ??
    (groups.length === 1 ? groups[0]?.id : undefined);

  const back = ini
    ? { href: `/initiatives/${ini.key}`, label: ini.key }
    : rel
      ? { href: `/releases/${rel.id}`, label: rel.name }
      : { href: groupKey ? `/features?group=${groupKey}` : "/features", label: "Features" };
  const cancel = (
    <Link className="keel-btn keel-btn--quiet" href={back.href}>
      Cancel
    </Link>
  );

  if (groups.length === 0)
    return (
      <>
        <PageHead eyebrow="Features" title="New feature" actions={cancel}>
          Every feature belongs to a product group, and there are none yet.
        </PageHead>
        <section className="keel-panel" style={{ maxWidth: 560 }}>
          {user.role === "admin" ? (
            <>
              <p>Add the teams or product areas that own features first.</p>
              <div className="keel-cluster">
                <Link className="keel-btn keel-btn--primary" href="/admin/product-groups">
                  Add a product group
                </Link>
              </div>
            </>
          ) : (
            <p>Ask an admin to add a product group, then come back.</p>
          )}
        </section>
      </>
    );

  const [groupOpts, initiativeOpts, releaseOpts, people] = await Promise.all([
    groupOptions(),
    initiativeOptions(),
    releaseOptions(),
    peopleOptions(),
  ]);

  return (
    <>
      <PageHead
        eyebrow={
          ini ? (
            <>
              <span className="keel-key">{ini.key}</span> · {ini.title}
            </>
          ) : rel ? (
            `${rel.productGroupKey} · ${rel.name}`
          ) : (
            "Features"
          )
        }
        title="New feature"
        actions={cancel}
      >
        It gets the next key, like {org.featureKeyPrefix}-{org.nextFeatureNumber}. Put that key in a
        branch name or pull request title to link the work.
      </PageHead>
      <section className="keel-panel" style={{ maxWidth: 760 }}>
        <ActionForm action={createFeatureAction} submit="Create feature" pending="Creating">
          <TextField name="title" label="Title" maxLength={TITLE_MAX} required />
          <TextArea
            name="problem"
            label="Problem"
            hint="Who has it and why it matters."
            maxLength={LONG_TEXT_MAX}
          />
          <div className="app-form-row">
            <SelectField
              name="productGroupId"
              label="Product group"
              options={groupOpts}
              defaultValue={groupId}
              empty={groupId ? undefined : "Choose a group"}
              required
            />
            <SelectField
              name="initiativeId"
              label="Initiative"
              options={initiativeOpts}
              defaultValue={ini?.id}
              empty="None"
            />
            <SelectField
              name="releaseId"
              label="Release"
              options={releaseOpts}
              defaultValue={rel?.id}
              empty="None"
              hint="One of the product group's releases."
            />
            <SelectField name="ownerId" label="Owner" options={people} empty="Nobody" />
            <TextField name="targetDate" label="Target date" type="date" />
          </div>
        </ActionForm>
      </section>
    </>
  );
}
