import { listUsersForPlatform } from "@shipped/planning";
import type { Metadata } from "next";
import { ActionForm, ButtonForm, TextField } from "@/components/forms";
import { getDb } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/platform";
import { grantAdminAction, revokeAdminAction } from "../actions";
import { ago, day } from "../format";

export const metadata: Metadata = { title: "Master admins" };

export default async function AdminsPage() {
  const { actor } = await requirePlatformAdmin();
  const admins = await listUsersForPlatform(getDb(), { adminsOnly: true });
  return (
    <>
      <div className="keel-stack">
        <span className="keel-eyebrow">Master admin</span>
        <h1 className="app-title">Master admins</h1>
        <p className="app-status">
          These people can see every organization and login, and suspend, delete, ban and sign in as
          anyone who isn't a master admin. They sign in here, separately from the app.
        </p>
      </div>
      <div className="app-columns">
        <table className="keel-table">
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col">Since</th>
              <th scope="col">Last seen</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {admins.map((a) => (
              <tr key={a.id}>
                <td>
                  <strong>
                    {a.name}
                    {a.id === actor.id ? " (you)" : ""}
                  </strong>
                  <br />
                  <span className="keel-meta">{a.email}</span>
                </td>
                <td className="keel-meta">{day(a.createdAt)}</td>
                <td className="keel-meta">{ago(a.lastSeenAt)}</td>
                <td>
                  {a.id !== actor.id && (
                    <ButtonForm
                      action={revokeAdminAction}
                      label="Remove"
                      pending="Removing"
                      hidden={{ userId: a.id }}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <section className="keel-panel">
          <h2 className="keel-panel__title">Add a master admin</h2>
          <p className="keel-meta">
            They need a Shipped login first (sign up, or an invitation to any organization).
          </p>
          <ActionForm action={grantAdminAction} submit="Add" pending="Adding" resetOnSuccess>
            <TextField name="email" label="Email" required />
          </ActionForm>
        </section>
      </div>
    </>
  );
}
