import { createPrivateKey, createSign } from "node:crypto";

// Calls to GitHub's REST API with fetch. Kept small on purpose: only what the app setup and the
// installation sync need. Snapshot fetches will add to it.

const API = "https://api.github.com";
const API_VERSION = "2022-11-28";

export class GitHubApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
  }
}

type Fetch = typeof fetch;

async function request<T>(
  path: string,
  init: { method?: string; token?: string; fetch?: Fetch } = {},
): Promise<T> {
  const res = await (init.fetch ?? fetch)(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: {
      accept: "application/vnd.github+json",
      "x-github-api-version": API_VERSION,
      "user-agent": "Shipped",
      ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new GitHubApiError(res.status, body?.message ?? `GitHub answered ${res.status}.`);
  }
  return (await res.json()) as T;
}

const b64url = (data: string | Buffer) => Buffer.from(data).toString("base64url");

/**
 * A JWT that authenticates as the app itself, signed with its private key (RS256). GitHub allows
 * at most 10 minutes; iat is backdated a minute for clock drift, as GitHub recommends.
 */
export function appJwt(appId: string, privateKeyPem: string, now = Date.now()): string {
  const iat = Math.floor(now / 1000) - 60;
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify({ iat, exp: iat + 9 * 60, iss: appId }));
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  const signature = signer.sign(createPrivateKey(privateKeyPem)).toString("base64url");
  return `${header}.${payload}.${signature}`;
}

/** What the manifest conversion returns. The secrets in it are shown only this once. */
export type ManifestConversion = {
  id: number;
  slug: string;
  name: string;
  html_url: string;
  owner: { login: string; type: string } | null;
  client_id: string | null;
  client_secret: string | null;
  webhook_secret: string | null;
  pem: string;
};

/** Trades the one-hour code from the manifest flow for the new app's credentials. */
export async function convertManifestCode(code: string, f?: Fetch): Promise<ManifestConversion> {
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(code))
    throw new GitHubApiError(400, "That code is not valid.");
  const result = await request<ManifestConversion>(`/app-manifests/${code}/conversions`, {
    method: "POST",
    fetch: f,
  });
  if (!result.pem || !result.webhook_secret)
    throw new GitHubApiError(502, "GitHub returned the app without its key or webhook secret.");
  return result;
}

export type AppCredentials = { appId: string; privateKey: string };

export async function getApp(creds: AppCredentials, f?: Fetch) {
  return request<{ id: number; slug: string; name: string; html_url: string }>("/app", {
    token: appJwt(creds.appId, creds.privateKey),
    fetch: f,
  });
}

export type Installation = {
  id: number;
  account: { login: string; type: string } | null;
  suspended_at: string | null;
};

export async function listInstallations(creds: AppCredentials, f?: Fetch) {
  return request<Installation[]>("/app/installations?per_page=100", {
    token: appJwt(creds.appId, creds.privateKey),
    fetch: f,
  });
}

/** A short-lived token (one hour) that acts as one installation. */
export async function createInstallationToken(
  creds: AppCredentials,
  installationId: number,
  f?: Fetch,
): Promise<string> {
  const { token } = await request<{ token: string }>(
    `/app/installations/${installationId}/access_tokens`,
    { method: "POST", token: appJwt(creds.appId, creds.privateKey), fetch: f },
  );
  return token;
}

export type RepoRef = { id: number; full_name: string; default_branch?: string };

/** Every repository an installation can see, following pages. */
export async function listInstallationRepos(token: string, f?: Fetch): Promise<RepoRef[]> {
  const repos: RepoRef[] = [];
  for (let page = 1; page <= 50; page++) {
    const res = await request<{ total_count: number; repositories: RepoRef[] }>(
      `/installation/repositories?per_page=100&page=${page}`,
      { token, fetch: f },
    );
    repos.push(...res.repositories);
    if (res.repositories.length < 100 || repos.length >= res.total_count) break;
  }
  return repos;
}
