import { schema } from "@shipped/db";
import { eq } from "@shipped/db/orm";
import type { AppCredentials, ManifestConversion } from "@shipped/github";
import { getDb } from "./db";
import { decryptSecret, encryptSecret } from "./secrets";

// The instance's GitHub App row, and its secrets in and out of encryption. Server only.

export type GithubAppRow = typeof schema.githubApp.$inferSelect;

const PURPOSE = {
  privateKey: "github_app.private_key",
  webhookSecret: "github_app.webhook_secret",
  clientSecret: "github_app.client_secret",
} as const;

export async function findGithubApp(): Promise<GithubAppRow | null> {
  const [row] = await getDb().select().from(schema.githubApp).limit(1);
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
  const [row] = await getDb()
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
    .returning();
  if (!row) throw new Error("github_app insert returned nothing");
  return row;
}

export async function forgetGithubApp(id: string): Promise<void> {
  await getDb().delete(schema.githubApp).where(eq(schema.githubApp.id, id));
}

/** The instance's public origin. The app's webhook and redirect URLs are built from it. */
export function publicOrigin(): string {
  const url = process.env.BETTER_AUTH_URL;
  if (!url) throw new Error("BETTER_AUTH_URL is not set");
  return new URL(url).origin;
}
