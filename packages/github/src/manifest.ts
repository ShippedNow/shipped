// GitHub's app-manifest flow: we post a manifest to GitHub, the admin confirms, and GitHub
// redirects back with a one-hour code that converts into the app's ID, private key and secrets.
// https://docs.github.com/en/apps/sharing-github-apps/registering-a-github-app-from-a-manifest

/** GitHub limits app names to 34 characters, and names are unique across all of GitHub. */
export const APP_NAME_MAX = 34;

/** A GitHub login: letters, digits and single hyphens, not at either end, 39 characters at most. */
export const GITHUB_LOGIN_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

/** Read-only, and only what status needs. The app never writes to a repository. */
export const APP_PERMISSIONS = {
  metadata: "read",
  contents: "read",
  pull_requests: "read",
  deployments: "read",
  actions: "read",
} as const;

/** Installation events arrive without subscribing, so they are not listed. */
export const APP_EVENTS = [
  "pull_request",
  "push",
  "deployment",
  "deployment_status",
  "workflow_run",
  "repository",
] as const;

export type AppManifest = {
  name: string;
  url: string;
  description: string;
  hook_attributes: { url: string; active: boolean };
  redirect_url: string;
  setup_url: string;
  setup_on_update: boolean;
  public: boolean;
  request_oauth_on_install: boolean;
  default_permissions: Record<string, string>;
  default_events: string[];
};

/** "Shipped Acme", cut to GitHub's limit. */
export function defaultAppName(organizationName: string): string {
  return `Shipped ${organizationName}`.trim().slice(0, APP_NAME_MAX).trim();
}

/**
 * The manifest for one organization's own app (the self-hosted path). `baseUrl` is the
 * instance's public origin; `adminPath` is that organization's GitHub admin page, such as
 * /acme/admin/github, where GitHub sends the admin back. Every app shares the one webhook URL:
 * deliveries name their app in a header, which picks the secret that verifies them.
 */
export function buildManifest(input: {
  name: string;
  baseUrl: string;
  adminPath: string;
}): AppManifest {
  const base = input.baseUrl.replace(/\/+$/, "");
  const admin = `/${input.adminPath.replace(/^\/+|\/+$/g, "")}`;
  return {
    name: input.name,
    url: "https://www.shipped.now",
    description: "Reads pull requests, commits and deployments for Shipped.",
    hook_attributes: { url: `${base}/api/webhooks/github`, active: true },
    redirect_url: `${base}${admin}/callback`,
    // Where GitHub sends the admin after they install the app or change its repositories.
    setup_url: `${base}${admin}`,
    setup_on_update: true,
    public: false,
    request_oauth_on_install: false,
    default_permissions: { ...APP_PERMISSIONS },
    default_events: [...APP_EVENTS],
  };
}

/** Where the manifest form posts: an organization's settings, or the signed-in person's. */
export function manifestPostUrl(input: {
  owner: { type: "organization"; login: string } | { type: "user" };
  state: string;
}): string {
  const path =
    input.owner.type === "organization"
      ? `/organizations/${encodeURIComponent(input.owner.login)}/settings/apps/new`
      : "/settings/apps/new";
  const url = new URL(path, "https://github.com");
  url.searchParams.set("state", input.state);
  return url.toString();
}
