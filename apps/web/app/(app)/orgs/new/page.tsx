import { listMemberships, NAME_MAX } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, TextField } from "@/components/forms";
import { SignOutButton } from "@/components/sign-out-button";
import { appUrl } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canCreateOrganization } from "@/lib/mode";
import { orgHref } from "@/lib/org";
import { requireSession } from "@/lib/session";
import { createOrganizationAction } from "./actions";

export const metadata: Metadata = { title: "New organization" };

export default async function NewOrganizationPage() {
  const { user } = await requireSession();
  const orgs = await listMemberships(getDb(), user.id);
  const allowed = canCreateOrganization(user);
  const base = appUrl("/").replace(/^https?:\/\//, "");

  return (
    <main className="auth-main">
      <span className="keel-topbar__name">Shipped</span>
      <section className="keel-panel" style={{ width: "100%", maxWidth: 480 }}>
        <span className="keel-eyebrow">{orgs.length ? "Another organization" : "Get started"}</span>
        <h1 className="keel-panel__title">Create an organization</h1>
        {allowed ? (
          <>
            <p>
              An organization is your company or team on Shipped: its people, plans and connected
              repositories, kept apart from every other organization.
            </p>
            <ActionForm action={createOrganizationAction} submit="Create" pending="Creating">
              <TextField name="name" label="Name" maxLength={NAME_MAX} required />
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
          <p>
            {orgs.length
              ? "Only the people who run this instance can create organizations. To join another one, ask its admin for an invitation link."
              : "You aren't in an organization yet. Ask an admin of yours for an invitation link; it brings you straight in."}
          </p>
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
