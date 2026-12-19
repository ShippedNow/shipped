import { listOpenInvitations } from "@shipped/auth";
import {
  isOnboarded,
  keysIssued,
  listGoals,
  listInitiatives,
  listProductGroups,
  memberCount,
  TIME_FRAME_MAX,
  TITLE_MAX,
} from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, CheckboxList, SelectField, TextField } from "@/components/forms";
import { goalOptions, groupOptions } from "@/lib/options";
import { requireOrg } from "@/lib/org";
import { InviteForm } from "../admin/users/forms";
import { addGoalStep, addGroupStep, addInitiativeStep, finishStep } from "./actions";
import { GroupFields } from "./group-fields";

export const metadata: Metadata = { title: "Get started" };

// The first run asks one question per screen. Naming, the key prefix and everything else live in
// Settings, so nothing here is needed before people can start planning.
const STEPS = ["groups", "team", "goals", "initiatives"] as const;
type Step = (typeof STEPS)[number];

type Search = Promise<{ step?: string }>;
type Params = Promise<{ org: string }>;

function Progress({ step }: { step: Step }) {
  const at = STEPS.indexOf(step) + 1;
  const optional = step === "goals" || step === "initiatives";
  return (
    <div className="keel-stack" style={{ gap: "var(--space-2)" }}>
      <span className="keel-eyebrow">
        Step {at} of {STEPS.length}
        {optional ? " · Optional" : ""}
      </span>
      <div
        className="app-progress"
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin={0}
        aria-valuemax={STEPS.length}
        aria-valuenow={at}
      >
        {STEPS.map((s, i) => (
          <span key={s} data-done={i < at || undefined} />
        ))}
      </div>
    </div>
  );
}

function Added({ label, items }: { label: string; items: React.ReactNode[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="app-plain-list app-first-run__list" aria-label={label}>
      {items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list rendered once
        <li key={i} className="keel-card">
          {item}
        </li>
      ))}
    </ul>
  );
}

export default async function WelcomePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  const { org, isAdmin, labels, ctx, href } = await requireOrg(params);

  if (!isAdmin)
    return (
      <div className="app-first-run">
        <span className="keel-eyebrow">Almost there</span>
        <h1 className="app-title">Your admin is still setting up</h1>
        <p className="app-status">
          An admin of {org.name} is still adding product groups and the first initiatives. You can
          look around in the meantime.
        </p>
        <div className="keel-cluster">
          <Link className="keel-btn" href={href("/features")}>
            Go to features
          </Link>
        </div>
      </div>
    );

  const [groups, people, invitations, goals, initiatives] = await Promise.all([
    listProductGroups(ctx),
    memberCount(ctx),
    listOpenInvitations(ctx),
    listGoals(ctx),
    listInitiatives(ctx),
  ]);
  const finished = isOnboarded(org);
  const prefix = org.featureKeyPrefix;

  const asked = (await searchParams).step;
  const step: Step | "done" =
    asked === "done" && finished
      ? "done"
      : STEPS.includes(asked as Step)
        ? (asked as Step)
        : finished
          ? "done"
          : groups.length === 0
            ? "groups"
            : "team";
  const at = step === "done" ? STEPS.length : STEPS.indexOf(step);
  const back = at > 0 ? STEPS[at - 1] : undefined;
  const next = STEPS[at + 1];

  if (step === "done")
    return (
      <div className="app-first-run">
        <div className="keel-stack" style={{ gap: "var(--space-2)" }}>
          <span className="keel-eyebrow">All set</span>
          <h1 className="app-title">{org.name} is ready</h1>
          <p className="app-status">
            Here's what you set up. Change any of it later from Admin in the sidebar.
          </p>
        </div>
        <Added
          label="Set up"
          items={[
            <>
              <span className="app-first-run__grow">
                {groups.length} product {groups.length === 1 ? "group" : "groups"}
              </span>
              <span className="keel-meta">{groups.map((g) => g.key).join(", ")}</span>
            </>,
            <>
              <span className="app-first-run__grow">
                {invitations.length} {invitations.length === 1 ? "person" : "people"} invited
              </span>
              <span className="keel-meta">
                {people} {people === 1 ? "member" : "members"}
              </span>
            </>,
            <>
              <span className="app-first-run__grow">
                {goals.length} {(goals.length === 1 ? labels.goal : labels.goals).toLowerCase()}
              </span>
              <span className="keel-meta">{goals[0]?.title ?? ""}</span>
            </>,
            <>
              <span className="app-first-run__grow">
                {initiatives.length} {initiatives.length === 1 ? "initiative" : "initiatives"}
              </span>
              {initiatives[0] && <span className="keel-key">{initiatives[0].key}</span>}
            </>,
          ]}
        />
        <section className="keel-panel">
          <h2 className="keel-panel__title">Next: connect GitHub</h2>
          <p style={{ margin: 0 }}>
            Shipped works out where each feature stands from its pull requests, merges and
            deployments. Connect GitHub to see the first work arrive.
          </p>
          <div className="keel-cluster">
            <Link className="keel-btn keel-btn--primary" href={href("/admin/github")}>
              Connect GitHub
            </Link>
            <Link className="keel-btn keel-btn--quiet" href={href("/goals")}>
              Go to {labels.goals}
            </Link>
          </div>
        </section>
        <p className="keel-meta" style={{ margin: 0 }}>
          Feature keys start with <span className="keel-key">{prefix}</span>, like {prefix}-1.{" "}
          {keysIssued(org) ? (
            "With the first key issued, the prefix is now set."
          ) : (
            <>
              You can change the prefix in <Link href={href("/admin/organization")}>Settings</Link>{" "}
              until the first key is issued.
            </>
          )}
        </p>
      </div>
    );

  return (
    <div className="app-first-run">
      <div className="app-first-run__top">
        <Progress step={step} />
        <Link className="keel-btn keel-btn--quiet" href={href("/goals")}>
          Finish later
        </Link>
      </div>

      {step === "groups" && (
        <>
          <div className="keel-stack" style={{ gap: "var(--space-2)" }}>
            <h1 className="app-title">What does your team build?</h1>
            <p className="app-status">
              Add a product group for each team or product area. Features and releases belong to
              one. You need at least one.
            </p>
          </div>
          <Added
            label="Product groups added"
            items={groups.map((g) => (
              <>
                <span className="keel-key">{g.key}</span>
                <span className="app-first-run__grow">{g.name}</span>
              </>
            ))}
          />
          <ActionForm
            action={addGroupStep}
            submit="Add group"
            pending="Adding"
            quiet={groups.length > 0}
            resetOnSuccess
          >
            <GroupFields />
          </ActionForm>
        </>
      )}

      {step === "team" && (
        <>
          <div className="keel-stack" style={{ gap: "var(--space-2)" }}>
            <h1 className="app-title">Who plans with you?</h1>
            <p className="app-status">
              Invite each person by email. Members plan and edit; admins also manage the team and
              settings.
            </p>
          </div>
          <Added
            label="Invited"
            items={invitations.map((i) => (
              <span key={i.email} className="app-first-run__grow">
                {i.email}
              </span>
            ))}
          />
          <InviteForm />
        </>
      )}

      {step === "goals" && (
        <>
          <div className="keel-stack" style={{ gap: "var(--space-2)" }}>
            <h1 className="app-title">What are you working toward?</h1>
            <p className="app-status">
              {labels.goals} are the outcomes your initiatives serve. Start with one or two company{" "}
              {labels.goals.toLowerCase()}; product groups can add their own later.
            </p>
          </div>
          <Added
            label={`${labels.goals} added`}
            items={goals.map((g) => (
              <>
                <span className="app-first-run__grow">{g.title}</span>
                <span className="keel-meta">{g.timeFrame ?? ""}</span>
              </>
            ))}
          />
          <ActionForm
            action={addGoalStep}
            submit={`Add ${labels.goal.toLowerCase()}`}
            pending="Adding"
            quiet={goals.length > 0}
            resetOnSuccess
          >
            <div className="app-first-run__row">
              <TextField name="title" label={labels.goal} maxLength={TITLE_MAX} required />
              <TextField
                name="timeFrame"
                label="Time frame"
                placeholder="2027 H1"
                maxLength={TIME_FRAME_MAX}
              />
            </div>
          </ActionForm>
          <p className="keel-meta" style={{ margin: 0 }}>
            Call them objectives or OKRs? Rename them in{" "}
            <Link href={href("/admin/organization")}>Settings</Link>.
          </p>
        </>
      )}

      {step === "initiatives" && (
        <>
          <div className="keel-stack" style={{ gap: "var(--space-2)" }}>
            <h1 className="app-title">What's the first big piece of work?</h1>
            <p className="app-status">
              An initiative groups the features that move a {labels.goal.toLowerCase()}, often
              across product groups. Add the one that matters most now.
            </p>
          </div>
          <Added
            label="Initiatives added"
            items={initiatives.map((i) => (
              <>
                <span className="keel-key">{i.key}</span>
                <span className="app-first-run__grow">{i.title}</span>
                <span className="keel-meta">{i.targetEnd ?? ""}</span>
              </>
            ))}
          />
          <ActionForm
            action={addInitiativeStep}
            submit="Add initiative"
            pending="Adding"
            quiet={initiatives.length > 0}
            resetOnSuccess
          >
            <TextField name="title" label="Initiative" maxLength={TITLE_MAX} required />
            {!keysIssued(org) && (
              <p className="keel-meta" style={{ margin: 0 }}>
                It'll be <span className="keel-key">{prefix}-I1</span>. {prefix} comes from your
                company name and is fixed once this first key exists.{" "}
                <Link href={href("/admin/organization")}>Change {prefix} first</Link>
              </p>
            )}
            <div className="app-first-run__row">
              <SelectField
                name="leadGroupId"
                label="Lead group"
                options={await groupOptions(ctx)}
                empty="None"
              />
              <TextField name="targetEnd" label="Target end" type="date" />
            </div>
            {goals.length > 0 && (
              <CheckboxList
                name="goalIds"
                label={`${labels.goal} it serves`}
                options={await goalOptions(ctx)}
              />
            )}
          </ActionForm>
        </>
      )}

      <div className="keel-cluster app-first-run__nav">
        {next ? (
          groups.length > 0 ? (
            <Link className="keel-btn keel-btn--primary" href={href(`/welcome?step=${next}`)}>
              Continue
            </Link>
          ) : (
            <span className="keel-meta">Add a product group to continue.</span>
          )
        ) : (
          <ActionForm action={finishStep} submit="Finish" pending="Finishing" />
        )}
        {back && (
          <Link className="keel-btn keel-btn--quiet" href={href(`/welcome?step=${back}`)}>
            Back
          </Link>
        )}
      </div>
    </div>
  );
}
