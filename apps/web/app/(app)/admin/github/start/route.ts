import {
  APP_NAME_MAX,
  buildManifest,
  GITHUB_LOGIN_PATTERN,
  manifestPostUrl,
} from "@shipped/github";
import { publicOrigin } from "@/lib/github-app";
import { requireAdmin } from "@/lib/session";
import { newState, STATE_COOKIE, STATE_COOKIE_PATH, STATE_MAX_AGE } from "../state";

export const dynamic = "force-dynamic";

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function back(error: string) {
  return Response.redirect(new URL(`/admin/github?error=${error}`, publicOrigin()), 303);
}

/**
 * Starts the manifest flow. GitHub only accepts the manifest as a form POST from the browser, so
 * this answers with a page holding that form, submitted straight away, and sets the state cookie
 * on the way.
 */
export async function POST(request: Request) {
  await requireAdmin();
  const origin = publicOrigin();
  // Only our own admin page may start this.
  if (request.headers.get("origin") !== origin) return back("origin");

  const form = await request.formData();
  const ownerType = form.get("ownerType") === "user" ? "user" : "organization";
  const login = String(form.get("orgLogin") ?? "").trim();
  const name = String(form.get("appName") ?? "").trim();
  if (ownerType === "organization" && !GITHUB_LOGIN_PATTERN.test(login)) return back("login");
  if (!name || name.length > APP_NAME_MAX) return back("name");

  const state = newState();
  const action = manifestPostUrl({
    owner: ownerType === "user" ? { type: "user" } : { type: "organization", login },
    state,
  });
  const manifest = JSON.stringify(buildManifest({ name, baseUrl: origin }));

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Continue to GitHub</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0F1217;color:#E8EAED;font:16px/1.5 Inter,system-ui,sans-serif}
button{font:inherit;font-weight:600;padding:10px 16px;border-radius:6px;border:0;background:#5CC8FF;color:#0F1217;cursor:pointer}</style>
</head><body>
<form id="manifest" method="post" action="${escapeHtml(action)}">
<input type="hidden" name="manifest" value="${escapeHtml(manifest)}">
<p>Taking you to GitHub to create the app.</p>
<button type="submit">Continue to GitHub</button>
</form>
<script>document.getElementById("manifest").submit()</script>
</body></html>`;

  const secure = origin.startsWith("https:") ? "; Secure" : "";
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "set-cookie": `${STATE_COOKIE}=${state}; Path=${STATE_COOKIE_PATH}; Max-Age=${STATE_MAX_AGE}; HttpOnly; SameSite=Lax${secure}`,
    },
  });
}
