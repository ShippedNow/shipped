import { asSystem, schema, withOrg } from "@shipped/db";
import { and, eq } from "@shipped/db/orm";
import type { AppCredentials, ManifestConversion } from "@shipped/github";
import { getDb } from "./db";
import { decryptSecret, encryptSecret } from "./secrets";

// Each organization's own GitHub App (the self-hosted path, created through the manifest flow),
// and its secrets in and out of encryption. Server only.
//
// Step 4 (hosted): one public "Shipped" app owned by ShippedNow, with credentials in Fly secrets,
// will sit beside these. Its installations map to organizations through the install callback,
// and findGithubAppByAppId will answer for it from the environment rather than this table.

export type GithubAppRow = typeof schema.githubApp.$inferSelect;

const PURPOSE = {
  privateKey: "github_app.private_key",
  webhookSecret: "github_app.webhook_secret",
  clientSecret: "github_app.client_secret",
} as const;

export async function findGithubApp(organizationId: string): Promise<GithubAppRow | null> {
  const [row] = await withOrg({ db: getDb(), organizationId }, (tx) =>
    tx
      .select()
      .from(schema.githubApp)
      .where(eq(schema.githubApp.organizationId, organizationId))
      .limit(1),
  );
  return row ?? null;
}

/**
 * The app a webhook delivery belongs to, from GitHub's app id header. Crosses organizations by
 * design: the delivery arrives before we know whose it is, and its signature is checked next.
 */
export async function findGithubAppByAppId(appId: string): Promise<GithubAppRow | null> {
  if (!/^\d{1,20}$/.test(appId)) return null;
  const [row] = await asSystem(getDb(), (tx) =>
    tx.select().from(schema.githubApp).where(eq(schema.githubApp.appId, appId)).limit(1),
  );
  return row ?? null;
}

export function appCredentials(row: GithubAppRow): AppCredentials {
  return { appId: row.appId, privateKey: decryptSecret(row.privateKeyEnc, PURPOSE.privateKey) };
}

export function webhookSecret(row: GithubAppRow): string {
  return decryptSecret(row.webhookSecretEnc, PURPOSE.webhookSecret);
}

/** Stores a freshly converted app. Refuses a second one: the table allows one per organization. */
export async function saveGithubApp(
  organizationId: string,
  app: ManifestConversion,
  createdById: string,
): Promise<GithubAppRow> {
  const [row] = await withOrg({ db: getDb(), organizationId }, (tx) =>
    tx
      .insert(schema.githubApp)
      .values({
        organizationId,
        appId: String(app.id),
        slug: app.slug,
        name: app.name,
        ownerLogin: app.owner?.login ?? null,
        htmlUrl: app.html_url,
        clientId: app.client_id,
        clientSecretEnc: app.client_secret
          ? encryptSecret(app.client_secret, PURPOSE.clientSecret)
          : null,
        privateKeyEnc: encryptSecret(app.pem, PURPOSE.privateKey),
        webhookSecretEnc: encryptSecret(app.webhook_secret ?? "", PURPOSE.webhookSecret),
        createdById,
      })
      .returning(),
  );
  if (!row) throw new Error("github_app insert returned nothing");
  return row;
}

export async function forgetGithubApp(organizationId: string, id: string): Promise<void> {
  await withOrg({ db: getDb(), organizationId }, (tx) =>
    tx
      .delete(schema.githubApp)
      .where(and(eq(schema.githubApp.id, id), eq(schema.githubApp.organizationId, organizationId))),
  );
}

/** The instance's public origin. The app's webhook and redirect URLs are built from it. */
export function publicOrigin(): string {
  const url = process.env.BETTER_AUTH_URL;
  if (!url) throw new Error("BETTER_AUTH_URL is not set");
  return new URL(url).origin;
}
