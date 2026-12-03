import { listOpenInvitations } from "@shipped/auth";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import {
  AccessButton,
  CreateUserForm,
  InviteForm,
  RevokeInviteButton,
  RoleButton,
  SetPasswordForm,
} from "./forms";

export const metadata: Metadata = { title: "Team" };

const day = (d: Date) => d.toISOString().slice(0, 10);

export default async function TeamPage() {
  const { user: me } = await requireAdmin();
  const [{ users }, invitations] = await Promise.all([
    getAuth().api.listUsers({
      headers: await headers(),
      query: { sortBy: "createdAt", sortDirection: "asc", limit: 500 },
    }),
    listOpenInvitations(getDb()),
  ]);
  const active = users.filter((u) => !u.banned);
  const admins = active.filter((u) => u.role === "admin").length;

  return (
    <>
      <div className="keel-stack">
        <span className="keel-eyebrow">Admin</span>
        <h1 className="app-title">Team</h1>
        <p className="app-status">
          {active.length} {active.length === 1 ? "person has" : "people have"} access, {admins} of
          them {admins === 1 ? "an admin" : "admins"}
          {invitations.length
            ? `, and ${invitations.length} ${invitations.length === 1 ? "invitation is" : "invitations are"} waiting`
            : ""}
          . Invite people with a link; they choose their own password.
        </p>
      </div>

      <div className="app-columns">
        <div className="keel-stack">
          <table className="keel-table">
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Role</th>
                <th scope="col">Since</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.banned ? "app-archived" : undefined}>
                  <td>
                    <strong>
                      {u.name}
                      {u.id === me.id ? " (you)" : ""}
                    </strong>
                    <br />
                    <span className="keel-meta">{u.email}</span>
                  </td>
                  <td>{u.banned ? "No access" : u.role === "admin" ? "Admin" : "Member"}</td>
                  <td className="keel-meta">{day(u.createdAt)}</td>
                  <td>
                    {u.id !== me.id && (
                      <div className="keel-cluster">
                        {!u.banned && <RoleButton userId={u.id} role={u.role ?? "user"} />}
                        <AccessButton userId={u.id} banned={Boolean(u.banned)} />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {invitations.length > 0 && (
            <section className="keel-stack">
              <h2 className="keel-panel__title">Waiting to join</h2>
              <table className="keel-table">
                <thead>
                  <tr>
                    <th scope="col">Invited</th>
                    <th scope="col">Role</th>
                    <th scope="col">Expires</th>
                    <th scope="col">
                      <span className="visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {invitations.map((i) => (
                    <tr key={i.id}>
                      <td>
                        {i.name ? <strong>{i.name}</strong> : null}
                        {i.name ? <br /> : null}
                        <span className="keel-meta">{i.email}</span>
                      </td>
                      <td>{i.role === "admin" ? "Admin" : "Member"}</td>
                      <td className="keel-meta">{day(i.expiresAt)}</td>
                      <td>
                        <RevokeInviteButton id={i.id} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="keel-meta">
                Lost a link? Invite the same address again; the old link stops working.
              </p>
            </section>
          )}
        </div>

        <div className="keel-stack">
          <section className="keel-panel">
            <h2 className="keel-panel__title">Invite someone</h2>
            <InviteForm />
          </section>
          <details className="keel-panel">
            <summary className="keel-panel__title">Set a password by hand</summary>
            <p>
              For someone who forgot theirs, or an account you create yourself. There is no email
              reset yet. Setting a password signs that person out everywhere.
            </p>
            <SetPasswordForm users={active.map((u) => ({ id: u.id, label: u.email }))} />
            <h3 className="keel-field__label" style={{ marginTop: 16 }}>
              Create an account with a password
            </h3>
            <CreateUserForm />
          </details>
        </div>
      </div>
    </>
  );
}
