import { recordDelivery, verifySignature } from "@shipped/github";
import { getDb } from "@/lib/db";
import { findGithubAppByAppId, webhookSecret } from "@/lib/github-app";

export const dynamic = "force-dynamic";

// GitHub webhook intake. Verify, record, answer fast: GitHub gives up after 10 seconds and does
// not retry on its own. Anything slow (fetching current state) belongs to worker jobs later.
// This route is outside the proxy matcher, which would truncate large bodies.

/** Headers worth keeping with a delivery. The signature is left out: it has done its job. */
const KEPT_HEADERS = [
  "x-github-event",
  "x-github-delivery",
  "x-github-hook-id",
  "x-github-hook-installation-target-id",
  "x-github-hook-installation-target-type",
  "user-agent",
];

export async function POST(request: Request) {
  // Several organizations may each have their own app, all posting here. GitHub names the app in
  // this header; its webhook secret then proves the delivery really came from GitHub for it.
  const appId = request.headers.get("x-github-hook-installation-target-id") ?? "";
  const app = await findGithubAppByAppId(appId);
  if (!app) return Response.json({ error: "No GitHub App here matches." }, { status: 404 });

  // The exact bytes received: the signature covers them, not a re-serialised copy.
  const body = new Uint8Array(await request.arrayBuffer());
  if (!verifySignature(webhookSecret(app), body, request.headers.get("x-hub-signature-256")))
    return Response.json({ error: "Signature does not match." }, { status: 401 });

  const eventType = request.headers.get("x-github-event") ?? "";
  const deliveryId = request.headers.get("x-github-delivery") ?? "";
  if (!eventType || !deliveryId)
    return Response.json({ error: "Missing event or delivery header." }, { status: 400 });
  if (eventType === "ping") return Response.json({ ok: true, pong: true });

  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return Response.json({ error: "Body is not JSON." }, { status: 400 });
  }

  const headers: Record<string, string> = {};
  for (const name of KEPT_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }

  const result = await recordDelivery(getDb(), {
    organizationId: app.organizationId,
    deliveryId,
    eventType,
    headers,
    payload,
  });
  // 202: accepted for later processing. A delivery with no installation (rare: app-level
  // events) is acknowledged but not kept, since raw deliveries belong to a source.
  return Response.json(result, { status: result.stored ? 202 : 200 });
}
