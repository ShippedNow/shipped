import { domainJoinOpen, getOrganizationForPlatform } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, ButtonForm, TextField } from "@/components/forms";
import { appUrl } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { platformHref } from "@/lib/platform";
import {
  deleteOrganizationAction,
  impersonateAction,
  reactivateOrganizationAction,
  suspendOrganizationAction,
} from "../../actions";
import { day } from "../../format";

export const metadata: Metadata = { title: "Organization" };

export default async function PlatformOrganizationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const found = await getOrganizationForPlatform(getDb(), id);
  if (!found) notFound();
  const { organization: org, members } = found;
  const admins = members.filter((m) => m.role === "admin");

  return (
    <>
      <div className="keel-stack">
        <Link className="keel-meta" href={platformHref("/orgs")}>
          ← Organizations
        </Link>
        <h1 className="app-title">
          {org.name}{" "}
          {org.suspendedAt ? <span className="platform-badge is-flagged">Suspended</span> : null}
        </h1>
        <p className="app-status">
          {appUrl(`/${org.slug}`).replace(/^https?:\/\//, "")} · created {day(org.createdAt)} ·{" "}
          {org.domain
            ? `owns ${org.domain}; ${domainJoinOpen(org) ? "colleagues join on their own" : "invitation only"}`
            : "no email domain"}
          .
        </p>
        {org.suspendedAt ? (
          <p className="keel-alert">
            Suspended {day(org.suspendedAt)}
            {org.suspendedReason ? `: ${org.suspendedReason}` : "."} Members see a notice instead of
            the organization.
          </p>
        ) : null}
      </div>

      <div className="app-columns">
        <section className="keel-stack">
          <h2 className="keel-panel__title">
            {members.length} {members.length === 1 ? "person" : "people"}, {admins.length}{" "}
            {admins.length === 1 ? "admin" : "admins"}
          </h2>
          <table className="keel-table">
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Role</th>
                <th scope="col">Joined</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.userId}>
                  <td>
                    <strong>{m.name}</strong>
                    {m.banned ? <span className="platform-badge is-flagged"> Banned</span> : null}
                    <br />
                    <span className="keel-meta">{m.email}</span>
                  </td>
                  <td>{m.role === "admin" ? "Admin" : "Member"}</td>
                  <td className="keel-meta">{day(m.joinedAt)}</td>
                  <td>
                    {!m.platformAdmin && !m.banned && !org.suspendedAt && (
                      <ButtonForm
                        action={impersonateAction}
                        label="Sign in as"
                        pending="Opening"
                        hidden={{ userId: m.userId }}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="keel-meta">
            “Sign in as” opens the app as that person for up to an hour, with a banner and a Stop
            button. It's recorded in Activity.
          </p>
        </section>

        <div className="keel-stack">
          <section className="keel-panel">
            <h2 className="keel-panel__title">{org.suspendedAt ? "Reactivate" : "Suspend"}</h2>
            {org.suspendedAt ? (
              <ButtonForm
                action={reactivateOrganizationAction}
                label="Reactivate"
                pending="Reactivating"
                hidden={{ id: org.id }}
              />
            ) : (
              <>
                <p className="keel-meta">
                  Members are locked out and new colleagues can't join. Nothing is deleted, and you
                  can reactivate it at any time.
                </p>
                <ActionForm
                  action={suspendOrganizationAction}
                  submit="Suspend"
                  pending="Suspending"
                  quiet
                >
                  <input type="hidden" name="id" value={org.id} />
                  <TextField
                    name="reason"
                    label="Reason (shown to members)"
                    maxLength={500}
                    placeholder="Unpaid invoice"
                  />
                </ActionForm>
              </>
            )}
          </section>
          <section className="keel-panel platform-danger">
            <h2 className="keel-panel__title">Delete</h2>
            <p className="keel-meta">
              Permanently deletes {org.name}: its plans, history, connected repositories and
              memberships. Logins stay, since people may be in other organizations. This can't be
              undone.
            </p>
            <ActionForm
              action={deleteOrganizationAction}
              submit="Delete forever"
              pending="Deleting"
              quiet
            >
              <input type="hidden" name="id" value={org.id} />
              <TextField name="confirmName" label={`Type ${org.name} to confirm`} required />
            </ActionForm>
          </section>
        </div>
      </div>
    </>
  );
}
