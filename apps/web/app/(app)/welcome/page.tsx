import { listOpenInvitations } from "@shipped/auth";
import {
  findOrganization,
  isOnboarded,
  LABEL_MAX,
  LONG_TEXT_MAX,
  labelsFor,
  listGoals,
  listInitiatives,
  listPeople,
  listProductGroups,
  NAME_MAX,
  settingsOf,
  TIME_FRAME_MAX,
  TITLE_MAX,
} from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, CheckboxList, SelectField, TextArea, TextField } from "@/components/forms";
import { getDb } from "@/lib/db";
import { goalOptions, groupOptions, peopleOptions } from "@/lib/options";
import { requireSession } from "@/lib/session";
import { InviteForm } from "../admin/users/forms";
import {
  addGoalStep,
  addGroupStep,
  addInitiativeStep,
  finishStep,
  saveLabelsStep,
  saveOrganizationStep,
} from "./actions";

export const metadata: Metadata = { title: "Get started" };

const STEPS = ["organization", "groups", "team", "goals", "initiatives"] as const;
type Step = (typeof STEPS)[number];

type Search = Promise<{ step?: string }>;

export default async function WelcomePage({ searchParams }: { searchParams: Search }) {
  const { user } = await requireSession();
  const db = getDb();
  const org = await findOrganization(db);

  if (user.role !== "admin")
    return (
      <div className="keel-stack" style={{ maxWidth: 640 }}>
        <span className="keel-eyebrow">Almost there</span>
        <h1 className="app-title">Your admin is still setting up</h1>
        <p className="app-status">
          An admin needs to name the organization and choose the feature key prefix before planning
          can start. Check back soon.
        </p>
        {org && (
          <div className="keel-cluster">
            <Link className="keel-btn" href="/features">
              Go to features
            </Link>
          </div>
        )}
      </div>
    );

  const labels = labelsFor(org);
  const [groups, people, invitations, goals, initiatives] = await Promise.all([
    org ? listProductGroups(db) : [],
    listPeople(db),
    listOpenInvitations(db),
    org ? listGoals(db) : [],
    org ? listInitiatives(db) : [],
  ]);

  const done: Record<Step, boolean> = {
    organization: Boolean(org),
    groups: groups.length > 0,
    team: people.length > 1 || invitations.length > 0,
    goals: goals.length > 0,
    initiatives: initiatives.length > 0,
  };
  const titles: Record<Step, string> = {
    organization: "Name your organization",
    groups: "Add product groups",
    team: "Invite your team",
    goals: `Set ${labels.goals.toLowerCase()}`,
    initiatives: "Add your first initiatives",
  };

  const asked = (await searchParams).step as Step | undefined;
  const firstOpen = STEPS.find((s) => !done[s]) ?? "initiatives";
  // Nothing past the organization step works until the organization exists.
  const step: Step = !org ? "organization" : asked && STEPS.includes(asked) ? asked : firstOpen;
  const index = STEPS.indexOf(step);
  const next = STEPS[index + 1];
  const finished = isOnboarded(org);

  return (
    <div className="app-welcome">
      <nav className="app-steps" aria-label="Setup steps">
        <span className="keel-eyebrow">Get started</span>
        <ol>
          <li data-done="true">
            <span className="app-steps__mark" aria-hidden="true">
              ✓
            </span>
            <span>Create your account</span>
          </li>
          {STEPS.map((s) => (
            <li key={s} data-done={done[s] || undefined}>
              <span className="app-steps__mark" aria-hidden="true">
                {done[s] ? "✓" : STEPS.indexOf(s) + 2}
              </span>
              {org || s === "organization" ? (
                <Link href={`/welcome?step=${s}`} aria-current={s === step ? "step" : undefined}>
                  {titles[s]}
                </Link>
              ) : (
                <span className="keel-meta">{titles[s]}</span>
              )}
              {done[s] && <span className="visually-hidden"> (done)</span>}
            </li>
          ))}
        </ol>
        {org && (
          <ActionForm
            action={finishStep}
            submit={finished ? "Back to Shipped" : "Finish setup"}
            pending="Finishing"
            quiet={!done.initiatives}
          />
        )}
        {org && !finished && (
          <p className="keel-meta">You can skip any step and come back from Admin later.</p>
        )}
      </nav>

      <section className="keel-stack app-welcome__body">
        <span className="keel-eyebrow">
          Step {index + 2} of {STEPS.length + 1}
        </span>
        <h1 className="app-title">{titles[step]}</h1>

        {step === "organization" && (
          <>
            <p className="app-status">
              Feature keys look like <span className="keel-key">SHP-142</span>: your prefix, then a
              number Shipped hands out. People put them in branch names and pull request titles to
              link work, so keep the prefix short. It can change until the first key is issued.
            </p>
            <section className="keel-panel">
              <ActionForm
                action={saveOrganizationStep}
                submit={org ? "Save and continue" : "Continue"}
                pending="Saving"
              >
                {org && <input type="hidden" name="version" value={org.version} />}
                <TextField
                  name="name"
                  label="Organization name"
                  defaultValue={org?.name}
                  maxLength={NAME_MAX}
                  required
                />
                <TextField
                  name="featureKeyPrefix"
                  label="Feature key prefix"
                  hint="2 to 6 letters or digits, starting with a letter."
                  defaultValue={org?.featureKeyPrefix}
                  maxLength={6}
                  placeholder="SHP"
                  mono
                  required
                />
              </ActionForm>
            </section>
          </>
        )}

        {step === "groups" && (
          <>
            <p className="app-status">
              A product group is a team or product area that owns features and releases, often one
              per Aha workspace. You need at least one before anyone can add a feature.
            </p>
            {groups.length > 0 && (
              <ul className="keel-cluster app-plain-list" aria-label="Product groups">
                {groups.map((g) => (
                  <li key={g.id} className="keel-card" style={{ padding: "8px 12px" }}>
                    <span className="keel-key">{g.key}</span> {g.name}
                  </li>
                ))}
              </ul>
            )}
            <section className="keel-panel">
              <h2 className="keel-panel__title">Add a product group</h2>
              <ActionForm action={addGroupStep} submit="Add group" pending="Adding" resetOnSuccess>
                <div className="app-form-row">
                  <TextField
                    name="key"
                    label="Key"
                    hint="2 to 10 letters or digits, like PLAT."
                    maxLength={10}
                    mono
                    required
                  />
                  <TextField name="name" label="Name" maxLength={NAME_MAX} required />
                </div>
              </ActionForm>
            </section>
          </>
        )}

        {step === "team" && (
          <>
            <p className="app-status">
              Create a link for each person and send it to them yourself, in chat or email. They
              choose their own password. Members plan and edit; admins also manage the team and
              settings.
            </p>
            {(people.length > 1 || invitations.length > 0) && (
              <p className="keel-meta">
                {people.length} {people.length === 1 ? "person has" : "people have"} joined
                {invitations.length
                  ? `; waiting on ${invitations.map((i) => i.email).join(", ")}`
                  : ""}
                . <Link href="/admin/users">Manage the team</Link>
              </p>
            )}
            <section className="keel-panel" style={{ maxWidth: 520 }}>
              <h2 className="keel-panel__title">Invite someone</h2>
              <InviteForm />
            </section>
          </>
        )}

        {step === "goals" && org && (
          <>
            <p className="app-status">
              {labels.goals} are the outcomes initiatives work toward. Company{" "}
              {labels.goals.toLowerCase()} belong to no group; a product group can have its own,
              under a company one. This step is optional.
            </p>
            <div className="app-columns">
              <div className="keel-stack">
                {goals.length > 0 && (
                  <ul className="keel-list app-plain-list">
                    {goals.map((g) => (
                      <li key={g.id} className="keel-evidence">
                        <span className="keel-eyebrow">{g.productGroupKey ?? "Company"}</span>
                        <span className="keel-evidence__title">{g.title}</span>
                        <span className="keel-meta">{g.timeFrame ?? ""}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <section className="keel-panel">
                  <h2 className="keel-panel__title">Add {labels.goal.toLowerCase()}</h2>
                  <ActionForm action={addGoalStep} submit="Add" pending="Adding" resetOnSuccess>
                    <TextField name="title" label="Title" maxLength={TITLE_MAX} required />
                    <div className="app-form-row">
                      <TextField
                        name="timeFrame"
                        label="Time frame"
                        placeholder="2027 H1"
                        maxLength={TIME_FRAME_MAX}
                      />
                      <SelectField
                        name="productGroupId"
                        label="Product group"
                        options={await groupOptions()}
                        empty="Company-wide"
                      />
                      <SelectField
                        name="ownerId"
                        label="Owner"
                        options={await peopleOptions()}
                        empty="Nobody"
                      />
                    </div>
                  </ActionForm>
                </section>
              </div>
              <section className="keel-panel">
                <h2 className="keel-panel__title">What does your team call them?</h2>
                <p>Some teams say objectives, outcomes or OKRs. Leave both empty for “Goals”.</p>
                <ActionForm action={saveLabelsStep} submit="Save name" pending="Saving" quiet>
                  <input type="hidden" name="version" value={org.version} />
                  <TextField
                    name="goalLabel"
                    label="One"
                    placeholder="Goal"
                    defaultValue={settingsOf(org).labels?.goal?.singular}
                    maxLength={LABEL_MAX}
                  />
                  <TextField
                    name="goalLabelPlural"
                    label="Many"
                    placeholder="Goals"
                    defaultValue={settingsOf(org).labels?.goal?.plural}
                    maxLength={LABEL_MAX}
                  />
                </ActionForm>
              </section>
            </div>
          </>
        )}

        {step === "initiatives" && org && (
          <>
            <p className="app-status">
              An initiative is a body of work toward one or more {labels.goals.toLowerCase()}, often
              across product groups. Each gets a key like{" "}
              <span className="keel-key">{org.featureKeyPrefix}-I1</span>. Add the few that matter
              most now; features come later.
            </p>
            {initiatives.length > 0 && (
              <ul className="keel-list app-plain-list">
                {initiatives.map((i) => (
                  <li key={i.id} className="keel-evidence">
                    <span className="keel-key">{i.key}</span>
                    <span className="keel-evidence__title">{i.title}</span>
                    <span className="keel-meta">{i.targetEnd ?? ""}</span>
                  </li>
                ))}
              </ul>
            )}
            <section className="keel-panel">
              <h2 className="keel-panel__title">Add an initiative</h2>
              <ActionForm
                action={addInitiativeStep}
                submit="Add initiative"
                pending="Adding"
                resetOnSuccess
              >
                <TextField name="title" label="Title" maxLength={TITLE_MAX} required />
                <TextArea name="description" label="Description" maxLength={LONG_TEXT_MAX} />
                <div className="app-form-row">
                  <SelectField
                    name="leadGroupId"
                    label="Lead group"
                    options={await groupOptions()}
                    empty="None"
                  />
                  <SelectField
                    name="ownerId"
                    label="Owner"
                    options={await peopleOptions()}
                    empty="Nobody"
                  />
                  <TextField name="targetStart" label="Target start" type="date" />
                  <TextField name="targetEnd" label="Target end" type="date" />
                </div>
                <CheckboxList
                  name="goalIds"
                  label={`${labels.goals} it serves`}
                  options={await goalOptions()}
                  hint={`No ${labels.goals.toLowerCase()} yet.`}
                />
              </ActionForm>
            </section>
          </>
        )}

        {next && org && (
          <div className="keel-cluster">
            <Link className="keel-btn" href={`/welcome?step=${next}`}>
              {done[step] ? "Next" : "Skip"}: {titles[next]}
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
