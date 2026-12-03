import {
  domainJoinOpen,
  isOnboarded,
  keysIssued,
  LABEL_MAX,
  labelsFor,
  NAME_MAX,
  settingsOf,
} from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, TextField } from "@/components/forms";
import { appUrl } from "@/lib/auth";
import { requireOrgAdmin } from "@/lib/org";
import { setDomainJoinAction, updateOrganizationAction } from "./actions";

export const metadata: Metadata = { title: "Organization" };

type Params = Promise<{ org: string }>;

export default async function OrganizationPage({ params }: { params: Params }) {
  const { org, href } = await requireOrgAdmin(params);

  const locked = keysIssued(org);
  const labels = labelsFor(org);
  const custom = settingsOf(org).labels?.goal;
  return (
    <div className="app-columns">
      <div className="keel-stack">
        <span className="keel-eyebrow">Admin</span>
        <h1 className="app-title">{org.name}</h1>
        <p className="app-status">
          Feature keys look like <span className="keel-key">{org.featureKeyPrefix}-142</span> and
          initiative keys like <span className="keel-key">{org.featureKeyPrefix}-I7</span>.{" "}
          {org.nextFeatureNumber - 1} feature{" "}
          {org.nextFeatureNumber === 2 ? "key has" : "keys have"} been issued.
        </p>
        <p className="keel-meta">
          Address: <span className="keel-key keel-key--quiet">{appUrl(href("/"))}</span>. It is
          fixed, so links people share keep working.
        </p>
        <p className="keel-meta">
          {isOnboarded(org) ? "Setup is finished. " : "Setup isn't finished yet. "}
          <Link href={href("/welcome")}>
            {isOnboarded(org) ? "Review the setup steps" : "Continue setup"}
          </Link>
        </p>
      </div>
      <div className="keel-stack">
        <section className="keel-panel">
          <h2 className="keel-panel__title">Settings</h2>
          <ActionForm action={updateOrganizationAction} submit="Save" pending="Saving">
            <input type="hidden" name="version" value={org.version} />
            <TextField
              name="name"
              label="Name"
              defaultValue={org.name}
              maxLength={NAME_MAX}
              required
            />
            {locked ? (
              <div className="keel-field">
                <span className="keel-field__label">Feature key prefix</span>
                <span className="keel-key">{org.featureKeyPrefix}</span>
                <span className="keel-field__hint">Fixed: keys have been issued with it.</span>
              </div>
            ) : (
              <TextField
                name="featureKeyPrefix"
                label="Feature key prefix"
                defaultValue={org.featureKeyPrefix}
                hint="Can change until the first key is issued."
                maxLength={6}
                mono
                required
              />
            )}
            <fieldset className="keel-field" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="keel-field__label" style={{ marginBottom: 4 }}>
                What you call goals
              </legend>
              <div className="app-form-row">
                <TextField
                  name="goalLabel"
                  label="One"
                  placeholder="Goal"
                  defaultValue={custom?.singular}
                  maxLength={LABEL_MAX}
                />
                <TextField
                  name="goalLabelPlural"
                  label="Many"
                  placeholder="Goals"
                  defaultValue={custom?.plural}
                  maxLength={LABEL_MAX}
                />
              </div>
              <span className="keel-field__hint">
                Shown in navigation and forms, currently “{labels.goals}”. Leave both empty for the
                default.
              </span>
            </fieldset>
          </ActionForm>
        </section>
        {org.domain && (
          <section className="keel-panel">
            <h2 className="keel-panel__title">Who can join</h2>
            <p className="keel-meta">
              {org.name} owns <strong>{org.domain}</strong> on Shipped.{" "}
              {domainJoinOpen(org)
                ? `Anyone who signs up with an @${org.domain} address and confirms it joins as a member.`
                : `People with an @${org.domain} address need an invitation to join.`}{" "}
              Someone you remove can only come back by invitation.
            </p>
            <ActionForm action={setDomainJoinAction} submit="Save" pending="Saving" quiet>
              <label className="keel-choice">
                <input type="checkbox" name="open" defaultChecked={domainJoinOpen(org)} />
                Let colleagues with an @{org.domain} address join on their own
              </label>
            </ActionForm>
          </section>
        )}
      </div>
    </div>
  );
}
