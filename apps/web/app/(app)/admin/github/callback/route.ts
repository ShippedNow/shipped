import { convertManifestCode, GitHubApiError } from "@shipped/github";
import { findOrganization } from "@shipped/planning";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { findGithubApp, publicOrigin, saveGithubApp } from "@/lib/github-app";
import { requireAdmin } from "@/lib/session";
import { STATE_COOKIE, STATE_COOKIE_PATH, stateMatches } from "../state";

export const dynamic = "force-dynamic";

/**
 * GitHub sends the admin back here after they create the app, with a one-hour code. The code is
 * traded for the app's credentials, which GitHub shows only this once, and stored encrypted.
 */
export async function GET(request: Request) {
  const { user } = await requireAdmin();
  const params = new URL(request.url).searchParams;
  const jar = await cookies();
  const expected = jar.get(STATE_COOKIE)?.value;

  // The state is single use: every answer clears it.
  const go = (query: string) => {
    const res = NextResponse.redirect(new URL(`/admin/github?${query}`, publicOrigin()), 303);
    res.cookies.delete({ name: STATE_COOKIE, path: STATE_COOKIE_PATH });
    return res;
  };

  if (!stateMatches(expected, params.get("state"))) return go("error=state");
  const code = params.get("code");
  if (!code) return go("error=code");

  const org = await findOrganization(getDb());
  if (!org) return go("error=no_org");
  if (await findGithubApp()) return go("error=exists");

  try {
    const app = await convertManifestCode(code);
    await saveGithubApp(org.id, app, user.id);
  } catch (err) {
    console.error("github manifest conversion failed", err);
    return go(
      err instanceof GitHubApiError && err.status === 404 ? "error=expired" : "error=conversion",
    );
  }
  return go("created=1");
}
