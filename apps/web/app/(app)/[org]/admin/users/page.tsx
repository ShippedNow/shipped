import { listOpenInvitations } from "@shipped/auth";
import { listMembers } from "@shipped/planning";
import type { Metadata } from "next";
import { requireOrgAdmin } from "@/lib/org";
import { InviteForm, RemoveMemberButton, RevokeInviteButton, RoleButton } from "./forms";

export const metadata: Metadata = { title: "Team" };

const day = (d: Date) => d.toISOString().slice(0, 10);

type Params = Promise<{ org: string }>;

export default async function TeamPage({ params }: { params: Params }) {
  const { ctx, org, session } = await requireOrgAdmin(params);
  const [members, invitations] = await Promise.all([listMembers(ctx), listOpenInvitations(ctx)]);
  const admins = members.filter((m) => m.role === "admin").length;
  const me = session.user.id;

  return (
    <>
      <div className="keel-stack">
        <span className="keel-eyebrow">Admin</span>
        <h1 className="app-title">Team</h1>
        <p className="app-status">
          {members.length} {members.length === 1 ? "person is" : "people are"} in {org.name},{" "}
          {admins} of them {admins === 1 ? "an admin" : "admins"}
          {invitations.length
            ? `, and ${invitations.length} ${invitations.length === 1 ? "invitation is" : "invitations are"} waiting`
            : ""}
          . Invite people with a link; someone new chooses their own password, and someone who
          already uses Shipped joins with their existing login.
        </p>
      </div>

      <div className="app-columns">
        <div className="keel-stack">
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
                    <strong>
                      {m.name}
                      {m.userId === me ? " (you)" : ""}
                    </strong>
                    <br />
                    <span className="keel-meta">{m.email}</span>
                  </td>
                  <td>{m.role === "admin" ? "Admin" : "Member"}</td>
                  <td className="keel-meta">{day(m.joinedAt)}</td>
                  <td>
                    {m.userId !== me && (
                      <div className="keel-cluster">
                        <RoleButton userId={m.userId} role={m.role} />
                        <RemoveMemberButton userId={m.userId} />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="keel-meta">
            Removing someone takes away {org.name} only. Their login, what they wrote and what they
            own here stay.
          </p>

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

        <section className="keel-panel">
          <h2 className="keel-panel__title">Invite someone</h2>
          <InviteForm />
        </section>
      </div>
    </>
  );
}
