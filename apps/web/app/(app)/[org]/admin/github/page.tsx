import { schema, sql, withOrg } from "@shipped/db";
import { and, desc, eq, inArray } from "@shipped/db/orm";
import { APP_NAME_MAX, defaultAppName } from "@shipped/github";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { ActionForm } from "@/components/forms";
import { getDb } from "@/lib/db";
import { findGithubApp, type GithubAppRow, publicOrigin } from "@/lib/github-app";
import { requireOrgAdmin } from "@/lib/org";
import { forgetGithubAction, syncGithubAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "GitHub" };

type Search = Promise<{ error?: string; created?: string; installation_id?: string }>;

const ERRORS: Record<string, string> = {
  origin: "That request did not come from this page. Start again from here.",
  login: "That GitHub organization name is not valid.",
  name: `Give the app a name of at most ${APP_NAME_MAX} characters.`,
  state:
    "The answer from GitHub did not match a request from this browser, so it was ignored. Start again from here.",
  code: "GitHub did not send a code back. Start again from here.",
  exists: "This organization already has a GitHub App.",
  expired:
    "The code from GitHub had expired or was already used. The app may exist on GitHub anyway: delete it there under Developer settings, then start again.",
  conversion:
    "GitHub created the app, but its credentials could not be fetched. Delete the app on GitHub under Developer settings, then start again.",
};

function when(d: Date) {
  return d.toISOString().slice(0, 16).replace("T", " ");
}

export default async function GithubPage({
  params: route,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Search;
}) {
  const { org, href } = await requireOrgAdmin(route);
  const params = await searchParams;
  const app = await findGithubApp(org.id);
  const error = params.error ? (ERRORS[params.error] ?? "Something went wrong.") : null;

  return (
    <>
      <div className="keel-stack">
        <span className="keel-eyebrow">Admin</span>
        <h1 className="app-title">GitHub</h1>
        <p className="app-status">
          {app
            ? "Shipped reads pull requests, commits and deployments through this GitHub App. It only reads; it never writes to a repository."
            : "Connect GitHub so Shipped can see pull requests, commits and deployments. Shipped creates its own GitHub App, with read-only access, in a few clicks."}
        </p>
      </div>
      {error && (
        <p className="keel-alert" role="alert">
          {error}
        </p>
      )}
      {params.created && (
        <p className="keel-meta" role="status">
          The app is created. Next, install it on the repositories Shipped should read.
        </p>
      )}
      {app ? (
        <Connected app={app} installed={Boolean(params.installation_id)} />
      ) : (
        <Create orgName={org.name} adminPath={href("/admin/github")} />
      )}
    </>
  );
}

async function Create({ orgName, adminPath }: { orgName: string; adminPath: string }) {
  const origin = publicOrigin();
  const host = (await headers()).get("host");
  // The cookie that protects the flow lives on this host, and GitHub returns to the public
  // origin, so the two have to be the same.
  const wrongHost = host !== null && host !== new URL(origin).host;

  return (
    <div className="app-columns">
      <div className="keel-stack">
        <h2 className="keel-panel__title">What happens</h2>
        <ol className="keel-stack" style={{ margin: 0, paddingLeft: 20 }}>
          <li>GitHub opens with the app's settings filled in. You confirm with Create.</li>
          <li>GitHub sends you back here, and Shipped stores the app's key, encrypted.</li>
          <li>You install the app on the repositories Shipped should read.</li>
        </ol>
        <p className="keel-meta">
          The app gets read-only access to metadata, contents, pull requests, deployments and
          actions, and nothing at the organization level. Its webhook goes to{" "}
          <span className="keel-key keel-key--quiet">{origin}/api/webhooks/github</span>.
        </p>
      </div>
      <section className="keel-panel">
        <h2 className="keel-panel__title">Create the GitHub App</h2>
        {wrongHost ? (
          <p className="keel-alert">
            This instance's public address is <a href={`${origin}${adminPath}`}>{origin}</a>. Open
            this page there to create the app.
          </p>
        ) : (
          <form className="keel-form" method="post" action={`${adminPath}/start`}>
            <fieldset className="keel-field" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="keel-field__label" style={{ marginBottom: 4 }}>
                Owner
              </legend>
              <div className="keel-choices">
                <label className="keel-choice">
                  <input type="radio" name="ownerType" value="organization" defaultChecked />A
                  GitHub organization
                </label>
                <label className="keel-choice">
                  <input type="radio" name="ownerType" value="user" />
                  My personal account
                </label>
              </div>
            </fieldset>
            <label className="keel-field">
              <span className="keel-field__label">Organization</span>
              <input
                className="keel-input"
                name="orgLogin"
                defaultValue="ShippedNow"
                maxLength={39}
                style={{ fontFamily: "var(--font-mono)" }}
              />
              <span className="keel-field__hint">
                Its login on GitHub. You need to be an owner. Ignored for a personal account.
              </span>
            </label>
            <label className="keel-field">
              <span className="keel-field__label">App name</span>
              <input
                className="keel-input"
                name="appName"
                defaultValue={defaultAppName(orgName)}
                maxLength={APP_NAME_MAX}
                required
              />
              <span className="keel-field__hint">
                Unique across all of GitHub, {APP_NAME_MAX} characters at most.
              </span>
            </label>
            <div className="keel-cluster">
              <button className="keel-btn keel-btn--primary" type="submit">
                Continue to GitHub
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

async function Connected({ app, installed }: { app: GithubAppRow; installed: boolean }) {
  const scope = { db: getDb(), organizationId: app.organizationId };
  const { sources, scopes, deliveries } = await withOrg(scope, async (db) => {
    const sources = await db
      .select()
      .from(schema.source)
      .where(
        and(eq(schema.source.organizationId, app.organizationId), eq(schema.source.kind, "github")),
      )
      .orderBy(schema.source.name);
    const ids = sources.map((s) => s.id);
    const [scopes, deliveries] = ids.length
      ? await Promise.all([
          db
            .select()
            .from(schema.sourceScope)
            .where(inArray(schema.sourceScope.sourceId, ids))
            .orderBy(schema.sourceScope.name),
          db
            .select({
              id: schema.rawDelivery.id,
              eventType: schema.rawDelivery.eventType,
              action: sql<string | null>`${schema.rawDelivery.payload}->>'action'`,
              repo: sql<string | null>`${schema.rawDelivery.payload}->'repository'->>'full_name'`,
              receivedAt: schema.rawDelivery.receivedAt,
              account: schema.source.name,
            })
            .from(schema.rawDelivery)
            .innerJoin(schema.source, eq(schema.source.id, schema.rawDelivery.sourceId))
            .where(inArray(schema.rawDelivery.sourceId, ids))
            .orderBy(desc(schema.rawDelivery.receivedAt))
            .limit(20),
        ])
      : [[], []];
    return { sources, scopes, deliveries };
  });

  const hookUrl = `${publicOrigin()}/api/webhooks/github`;

  return (
    <div className="app-columns">
      <div className="keel-stack">
        <section className="app-tiles" aria-label="App">
          <div className="keel-stat">
            <span className="keel-stat__label">App</span>
            <span className="keel-stat__value">{app.name}</span>
            <span className="keel-meta">
              ID {app.appId}
              {app.ownerLogin ? `, owned by ${app.ownerLogin}` : ""}
            </span>
          </div>
          <div className={`keel-stat${sources.length ? "" : " is-flagged"}`}>
            <span className="keel-stat__label">Installations</span>
            <span className="keel-stat__value">{sources.length}</span>
            <span className="keel-meta">
              {scopes.filter((s) => s.hookStatus !== "disabled").length} repositories visible
            </span>
          </div>
        </section>

        <h2 className="keel-panel__title">Installations</h2>
        {sources.length === 0 ? (
          <p className="keel-meta">
            {installed
              ? "GitHub says the app is installed, but its installation event has not arrived yet. Sync from GitHub to fetch it."
              : "Not installed anywhere yet. Install it on the repositories Shipped should read."}
          </p>
        ) : (
          <div className="keel-list">
            {sources.map((s) => {
              const repos = scopes.filter((r) => r.sourceId === s.id);
              return (
                <div className="keel-evidence" key={s.id}>
                  <span className="keel-key">{s.name}</span>
                  <span>
                    <span className="keel-evidence__title">
                      {repos.length === 0
                        ? "No repositories"
                        : repos
                            .map((r) =>
                              r.hookStatus === "disabled" ? `${r.name} (removed)` : r.name,
                            )
                            .join(", ")}
                    </span>
                    <br />
                    <span className="keel-meta">
                      {(s.config as { accountType?: string }).accountType ?? "Account"} · installed{" "}
                      {when(s.createdAt)}
                    </span>
                  </span>
                  <span
                    className={`keel-evidence__state${s.status === "active" ? " is-open" : ""}`}
                  >
                    {s.status === "active"
                      ? "Active"
                      : s.status === "paused"
                        ? "Removed or suspended"
                        : "Error"}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <h2 className="keel-panel__title">Recent deliveries</h2>
        {deliveries.length === 0 ? (
          <p className="keel-meta">No webhook deliveries recorded yet.</p>
        ) : (
          <table className="keel-table">
            <thead>
              <tr>
                <th scope="col">Received</th>
                <th scope="col">Event</th>
                <th scope="col">Repository</th>
              </tr>
            </thead>
            <tbody>
              {deliveries.map((d) => (
                <tr key={d.id}>
                  <td className="keel-meta">{when(d.receivedAt)}</td>
                  <td>
                    <span className="keel-key keel-key--quiet">
                      {d.eventType}
                      {d.action ? `.${d.action}` : ""}
                    </span>
                  </td>
                  <td>{d.repo ?? <span className="keel-meta">{d.account}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="keel-stack">
        <section className="keel-panel">
          <h2 className="keel-panel__title">On GitHub</h2>
          <div className="keel-cluster">
            <a className="keel-btn keel-btn--primary" href={`${app.htmlUrl}/installations/new`}>
              Install on GitHub
            </a>
            <a className="keel-btn" href={app.htmlUrl}>
              App page
            </a>
          </div>
          <p className="keel-meta">
            Webhooks go to <span className="keel-key keel-key--quiet">{hookUrl}</span>. If this
            instance's address changes, update the webhook URL in the app's settings on GitHub.
          </p>
        </section>
        <section className="keel-panel">
          <h2 className="keel-panel__title">Sync from GitHub</h2>
          <p>
            Asks GitHub which installations and repositories the app has. Use it if a webhook was
            missed, such as an install made before the webhook worked.
          </p>
          <ActionForm action={syncGithubAction} submit="Sync now" pending="Syncing" quiet />
        </section>
        <section className="keel-panel">
          <h2 className="keel-panel__title">Disconnect</h2>
          <p>
            Forgets the app's credentials here. The app stays on GitHub until you delete it there,
            and what Shipped already recorded stays.
          </p>
          <ActionForm action={forgetGithubAction} submit="Disconnect" pending="Disconnecting" quiet>
            <label className="keel-choice">
              <input type="checkbox" name="confirm" required />I understand
            </label>
          </ActionForm>
        </section>
      </div>
    </div>
  );
}
