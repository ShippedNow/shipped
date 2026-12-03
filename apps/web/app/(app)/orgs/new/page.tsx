import { listMemberships, NAME_MAX } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, TextField } from "@/components/forms";
import { SignOutButton } from "@/components/sign-out-button";
import { appUrl } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { type OrgCreation, orgCreation } from "@/lib/onboarding";
import { orgHref } from "@/lib/org";
import { requireSession } from "@/lib/session";
import { createOrganizationAction } from "./actions";

export const metadata: Metadata = { title: "New organization" };

/** A starting name from the domain: acme-labs.com becomes "Acme Labs". */
function nameFromDomain(domain: string | null): string | undefined {
  const label = domain?.split(".")[0];
  if (!label) return undefined;
  return label
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function refusal(creation: Exclude<OrgCreation, { allowed: true }>, hasOrgs: boolean): string {
  switch (creation.reason) {
    case "taken": {
      const org = creation.organization;
      if (org?.suspendedAt)
        return `${org.name} already uses Shipped for ${creation.domain}, but its account is suspended.`;
      return `${org?.name ?? "Your company"} already uses Shipped for ${creation.domain}. Its admins add people by invitation, or an admin removed you; ask one of them to invite you.`;
    }
    case "personal":
      return hasOrgs
        ? "Organizations are set up from a company email domain, and this account uses a personal address. To join another organization, ask its admin for an invitation."
        : "You aren't in an organization yet, and personal addresses can't start one. Ask an admin of yours for an invitation link; it brings you straight in.";
    case "unverified":
      return "Confirm your email first: open the link we sent you.";
    default:
      return hasOrgs
        ? "Only the people who run this instance can create organizations. To join another one, ask its admin for an invitation link."
        : "You aren't in an organization yet. Ask an admin of yours for an invitation link; it brings you straight in.";
  }
}

export default async function NewOrganizationPage() {
  const { user } = await requireSession();
  const orgs = await listMemberships(getDb(), user.id);
  const creation = await orgCreation(user);
  const base = appUrl("/").replace(/^https?:\/\//, "");

  return (
    <main className="auth-main">
      <span className="keel-topbar__name">Shipped</span>
      <section className="keel-panel" style={{ width: "100%", maxWidth: 480 }}>
        <span className="keel-eyebrow">{orgs.length ? "Another organization" : "Get started"}</span>
        <h1 className="keel-panel__title">
          {creation.allowed && creation.domain ? "Set up your company" : "Create an organization"}
        </h1>
        {creation.allowed ? (
          <>
            <p>
              An organization is your company or team on Shipped: its people, plans and connected
              repositories, kept apart from every other organization.
              {creation.domain
                ? ` You're the first from ${creation.domain}, so you'll be its admin. Colleagues who sign up with an @${creation.domain} address join it on their own; you can turn that off.`
                : ""}
            </p>
            <ActionForm action={createOrganizationAction} submit="Create" pending="Creating">
              <TextField
                name="name"
                label="Name"
                maxLength={NAME_MAX}
                defaultValue={nameFromDomain(creation.domain)}
                required
              />
              <TextField
                name="slug"
                label="Address"
                hint={`Where it lives: ${base}your-address. Leave empty to make one from the name. It can't change later.`}
                maxLength={40}
                placeholder="acme"
                mono
              />
              <TextField
                name="featureKeyPrefix"
                label="Feature key prefix"
                hint="2 to 6 letters or digits, like SHP. Keys look like SHP-142."
                maxLength={6}
                placeholder="SHP"
                mono
                required
              />
            </ActionForm>
          </>
        ) : (
          <p>{refusal(creation, orgs.length > 0)}</p>
        )}
        <div className="keel-cluster">
          {orgs.map((o) => (
            <Link key={o.slug} className="keel-btn keel-btn--quiet" href={orgHref(o.slug)}>
              Back to {o.name}
            </Link>
          ))}
          {orgs.length === 0 && <SignOutButton />}
        </div>
      </section>
    </main>
  );
}
