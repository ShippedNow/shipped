import { getGoal, LONG_TEXT_MAX, TITLE_MAX } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, CheckboxList, SelectField, TextArea, TextField } from "@/components/forms";
import { PageHead } from "@/components/page-head";
import { getDb } from "@/lib/db";
import { getLabels } from "@/lib/labels";
import {
  goalOptions,
  groupOptions,
  idParam,
  peopleOptions,
  type SearchParams,
} from "@/lib/options";
import { requireOrganizationPage } from "@/lib/planning";
import { createInitiativeAction } from "../actions";

export const metadata: Metadata = { title: "New initiative" };

// From a goal's page (?goal=<id>) the goal comes ticked, and the lead group defaults to the
// goal's group.
export default async function NewInitiativePage({ searchParams }: { searchParams: SearchParams }) {
  const org = await requireOrganizationPage();
  const goalId = idParam((await searchParams).goal);
  const db = getDb();
  const [labels, found, groups, goals, people] = await Promise.all([
    getLabels(),
    goalId ? getGoal(db, goalId) : null,
    groupOptions(),
    goalOptions(),
    peopleOptions(),
  ]);
  const goal = found && !found.archivedAt ? found : null;
  const back = goal ? `/goals/${goal.id}` : "/initiatives";

  return (
    <>
      <PageHead
        eyebrow={goal ? `For ${goal.title}` : "Initiatives"}
        title="New initiative"
        actions={
          <Link className="keel-btn keel-btn--quiet" href={back}>
            Cancel
          </Link>
        }
      >
        An initiative groups features, often across product groups, toward one or more{" "}
        {labels.goals.toLowerCase()}. It gets the next key, like {org.featureKeyPrefix}-I
        {org.nextInitiativeNumber}.
      </PageHead>
      <section className="keel-panel" style={{ maxWidth: 760 }}>
        <ActionForm action={createInitiativeAction} submit="Create initiative" pending="Creating">
          <TextField name="title" label="Title" maxLength={TITLE_MAX} required />
          <TextArea name="description" label="Description" maxLength={LONG_TEXT_MAX} />
          <div className="app-form-row">
            <SelectField
              name="leadGroupId"
              label="Lead group"
              options={groups}
              defaultValue={goal?.productGroupId}
              empty="None"
            />
            <SelectField name="ownerId" label="Owner" options={people} empty="Nobody" />
            <TextField name="targetStart" label="Target start" type="date" />
            <TextField name="targetEnd" label="Target end" type="date" />
          </div>
          <CheckboxList
            name="goalIds"
            label={`${labels.goals} it serves`}
            options={goals}
            defaultValue={goal ? [goal.id] : []}
            hint={`No ${labels.goals.toLowerCase()} yet.`}
          />
        </ActionForm>
      </section>
    </>
  );
}
