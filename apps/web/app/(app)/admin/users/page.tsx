import type { Metadata } from "next";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { requireAdmin } from "@/lib/session";
import { CreateUserForm, SetPasswordForm } from "./forms";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const { user: me } = await requireAdmin();
  const { users } = await getAuth().api.listUsers({
    headers: await headers(),
    query: { sortBy: "createdAt", sortDirection: "asc", limit: 500 },
  });
  const admins = users.filter((u) => u.role === "admin").length;

  return (
    <>
      <div className="keel-stack">
        <span className="keel-eyebrow">Admin</span>
        <h1 className="app-title">Users</h1>
        <p className="app-status">
          {users.length} {users.length === 1 ? "person has" : "people have"} access, {admins} of
          them {admins === 1 ? "an admin" : "admins"}. People sign in with an email and password an
          admin sets here.
        </p>
      </div>

      <div className="app-columns">
        <ul className="keel-list app-plain-list" aria-label="Users">
          {users.map((u) => (
            <li className="keel-evidence" key={u.id}>
              <span className="keel-eyebrow">{u.role === "admin" ? "Admin" : "User"}</span>
              <span>
                <span className="keel-evidence__title">
                  {u.name}
                  {u.id === me.id ? " (you)" : ""}
                </span>
                <br />
                <span className="keel-meta">{u.email}</span>
              </span>
              <span className="keel-meta">Added {u.createdAt.toISOString().slice(0, 10)}</span>
            </li>
          ))}
        </ul>

        <div className="keel-stack">
          <section className="keel-panel">
            <h2 className="keel-panel__title">Add a person</h2>
            <CreateUserForm />
          </section>
          <section className="keel-panel">
            <h2 className="keel-panel__title">Set a password</h2>
            <p>For a forgotten password. There is no email reset yet.</p>
            <SetPasswordForm users={users.map((u) => ({ id: u.id, label: u.email }))} />
          </section>
        </div>
      </div>
    </>
  );
}
