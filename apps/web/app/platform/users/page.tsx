import { listUsersForPlatform } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, ButtonForm, TextField } from "@/components/forms";
import { getDb } from "@/lib/db";
import { platformHref, requirePlatformAdmin } from "@/lib/platform";
import {
  banUserAction,
  impersonateAction,
  revokeSessionsAction,
  unbanUserAction,
} from "../actions";
import { ago, day, plural } from "../format";
import { Search } from "../search";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { actor } = await requirePlatformAdmin();
  const { q } = await searchParams;
  const users = await listUsersForPlatform(getDb(), { q });
  return (
    <>
      <div className="keel-stack">
        <span className="keel-eyebrow">Master admin</span>
        <h1 className="app-title">Users</h1>
        <p className="app-status">
          {q
            ? `${plural(users.length, "login")} match “${q}”.`
            : `${plural(users.length, "login")}, newest first.`}{" "}
          A login can belong to several organizations. Banning blocks it everywhere and signs it
          out.
        </p>
      </div>
      <Search q={q} placeholder="Name or email" />
      <table className="keel-table">
        <thead>
          <tr>
            <th scope="col">Person</th>
            <th scope="col">Organizations</th>
            <th scope="col">Joined</th>
            <th scope="col">Last seen</th>
            <th scope="col">
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>
                <strong>{u.name}</strong>{" "}
                {u.platformAdmin ? <span className="platform-badge">Master admin</span> : null}
                {u.banned ? <span className="platform-badge is-flagged">Banned</span> : null}
                {!u.emailVerified ? <span className="platform-badge">Unconfirmed</span> : null}
                <br />
                <span className="keel-meta">{u.email}</span>
                {u.banReason ? (
                  <>
                    <br />
                    <span className="keel-meta">Ban reason: {u.banReason}</span>
                  </>
                ) : null}
              </td>
              <td>
                {u.memberships.length === 0 ? (
                  <span className="keel-meta">None</span>
                ) : (
                  u.memberships.map((m, i) => (
                    <span key={m.organizationId}>
                      {i > 0 ? ", " : ""}
                      <Link href={platformHref(`/orgs/${m.organizationId}`)}>{m.name}</Link>
                      {m.role === "admin" ? <span className="keel-meta"> (admin)</span> : null}
                    </span>
                  ))
                )}
              </td>
              <td className="keel-meta">{day(u.createdAt)}</td>
              <td className="keel-meta">{ago(u.lastSeenAt)}</td>
              <td>
                {u.id !== actor.id && (
                  <div className="keel-cluster">
                    {!u.platformAdmin && !u.banned && (
                      <ButtonForm
                        action={impersonateAction}
                        label="Sign in as"
                        pending="Opening"
                        hidden={{ userId: u.id }}
                      />
                    )}
                    <ButtonForm
                      action={revokeSessionsAction}
                      label="Sign out everywhere"
                      pending="Signing out"
                      hidden={{ userId: u.id }}
                    />
                    {u.banned ? (
                      <ButtonForm
                        action={unbanUserAction}
                        label="Unban"
                        pending="Unbanning"
                        hidden={{ userId: u.id }}
                      />
                    ) : (
                      !u.platformAdmin && (
                        <details>
                          <summary className="keel-btn keel-btn--quiet">Ban</summary>
                          <ActionForm action={banUserAction} submit="Ban" pending="Banning" quiet>
                            <input type="hidden" name="userId" value={u.id} />
                            <TextField
                              name="reason"
                              label="Reason (only admins see it)"
                              maxLength={500}
                            />
                          </ActionForm>
                        </details>
                      )
                    )}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
