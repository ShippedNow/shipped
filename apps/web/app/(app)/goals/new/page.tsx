import { getGoal, listProductGroups, TIME_FRAME_MAX, TITLE_MAX } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SelectField, TextField } from "@/components/forms";
import { PageHead } from "@/components/page-head";
import { getDb } from "@/lib/db";
import { getLabels } from "@/lib/labels";
import {
  goalOptions,
  groupOptions,
  idParam,
  param,
  peopleOptions,
  type SearchParams,
} from "@/lib/options";
import { requireOrganizationPage } from "@/lib/planning";
import { createGoalAction } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `New ${(await getLabels()).goal.toLowerCase()}` };
}

// From a goal's page (?parent=<id>) the new one sits under it and inherits its time frame and
// group as starting values.
export default async function NewGoalPage({ searchParams }: { searchParams: SearchParams }) {
  await requireOrganizationPage();
  const q = await searchParams;
  const parentId = idParam(q.parent);
  const groupKey = param(q.group)?.toUpperCase();
  const db = getDb();
  const [labels, found, groupRows, groups, parents, people] = await Promise.all([
    getLabels(),
    parentId ? getGoal(db, parentId) : null,
    listProductGroups(db),
    groupOptions(),
    goalOptions(),
    peopleOptions(),
  ]);
  const parent = found && !found.archivedAt ? found : null;
  const groupId = groupRows.find((g) => g.key === groupKey)?.id ?? parent?.productGroupId;
  const one = labels.goal.toLowerCase();

  return (
    <>
      <PageHead
        eyebrow={parent ? `Under ${parent.title}` : labels.goals}
        title={`New ${one}`}
        actions={
          <Link
            className="keel-btn keel-btn--quiet"
            href={parent ? `/goals/${parent.id}` : "/goals"}
          >
            Cancel
          </Link>
        }
      >
        Company {labels.goals.toLowerCase()} have no product group. A product group's{" "}
        {labels.goals.toLowerCase()} can sit under a company one.
      </PageHead>
      <section className="keel-panel" style={{ maxWidth: 760 }}>
        <ActionForm action={createGoalAction} submit={`Create ${one}`} pending="Creating">
          <TextField name="title" label="Title" maxLength={TITLE_MAX} required />
          <div className="app-form-row">
            <SelectField
              name="productGroupId"
              label="Product group"
              options={groups}
              defaultValue={groupId}
              empty={`None (company ${one})`}
            />
            <SelectField
              name="parentGoalId"
              label={`Under ${one}`}
              options={parents}
              defaultValue={parent?.id}
              empty="None"
            />
            <TextField
              name="timeFrame"
              label="Time frame"
              placeholder="FY27"
              defaultValue={parent?.timeFrame}
              maxLength={TIME_FRAME_MAX}
            />
            <SelectField name="ownerId" label="Owner" options={people} empty="Nobody" />
          </div>
        </ActionForm>
      </section>
    </>
  );
}
