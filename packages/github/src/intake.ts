import { type Db, schema, sql, type Tx, withOrg } from "@shipped/db";
import { and, eq, inArray } from "@shipped/db/orm";
import {
  type AppCredentials,
  createInstallationToken,
  listInstallationRepos,
  listInstallations,
  type RepoRef,
} from "./api";

// Records what GitHub tells us about installations and keeps every verified delivery. One
// installation is one `source` (kind "github"); each repository it can see is a `source_scope`
// (kind "repo") with a `repo` row. A delivery is only a hint: later jobs fetch current state.

type Executor = Db | Tx;

export type SourceConfig = {
  installationId: number;
  accountLogin: string | null;
  accountType: string | null;
};

type Account = { login?: string; type?: string } | null | undefined;

async function findSource(tx: Executor, organizationId: string, installationId: number) {
  const [row] = await tx
    .select()
    .from(schema.source)
    .where(
      and(
        eq(schema.source.organizationId, organizationId),
        eq(schema.source.kind, "github"),
        sql`${schema.source.config}->>'installationId' = ${String(installationId)}`,
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * The source for an installation, created on first sight. GitHub can send the installation event
 * and the first repository events at the same moment, so creation is serialised per installation.
 * A delivery that arrives before the installation event (say the install happened while the
 * webhook was failing) still finds a home; the account fills in when GitHub names it.
 */
async function ensureSource(
  tx: Tx,
  organizationId: string,
  installationId: number,
  account?: Account,
  status?: "active" | "paused",
) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`github-installation:${installationId}`}))`,
  );
  const existing = await findSource(tx, organizationId, installationId);
  const config: SourceConfig = {
    installationId,
    accountLogin: account?.login ?? (existing?.config.accountLogin as string | undefined) ?? null,
    accountType: account?.type ?? (existing?.config.accountType as string | undefined) ?? null,
  };
  const name = config.accountLogin ?? `Installation ${installationId}`;
  if (!existing) {
    const [row] = await tx
      .insert(schema.source)
      .values({ organizationId, kind: "github", name, config, status: status ?? "active" })
      .returning();
    if (!row) throw new Error("source insert returned nothing");
    return row;
  }
  const changed =
    existing.name !== name ||
    JSON.stringify(existing.config) !== JSON.stringify({ ...existing.config, ...config }) ||
    (status !== undefined && existing.status !== status);
  if (!changed) return existing;
  const [row] = await tx
    .update(schema.source)
    .set({ name, config: { ...existing.config, ...config }, status: status ?? existing.status })
    .where(eq(schema.source.id, existing.id))
    .returning();
  return row ?? existing;
}

/** Adds or refreshes repositories, and marks them healthy again if they had been removed. */
async function upsertRepos(tx: Tx, organizationId: string, sourceId: string, repos: RepoRef[]) {
  for (const r of repos) {
    const externalId = String(r.id);
    const [scope] = await tx
      .insert(schema.sourceScope)
      .values({
        organizationId,
        sourceId,
        kind: "repo",
        externalId,
        name: r.full_name,
        hookStatus: "healthy",
      })
      .onConflictDoUpdate({
        target: [
          schema.sourceScope.sourceId,
          schema.sourceScope.kind,
          schema.sourceScope.externalId,
        ],
        set: { name: r.full_name, hookStatus: "healthy", hookCheckedAt: new Date() },
      })
      .returning({ id: schema.sourceScope.id });
    if (!scope) throw new Error("source_scope upsert returned nothing");
    await tx
      .insert(schema.repo)
      .values({
        organizationId,
        sourceScopeId: scope.id,
        externalId,
        name: r.full_name,
        url: `https://github.com/${r.full_name}`,
        mainlineBranch: r.default_branch ?? "main",
      })
      .onConflictDoUpdate({
        target: [schema.repo.sourceScopeId, schema.repo.externalId],
        set: {
          name: r.full_name,
          url: `https://github.com/${r.full_name}`,
          ...(r.default_branch ? { mainlineBranch: r.default_branch } : {}),
        },
      });
  }
}

/**
 * A repository the app can no longer see. Its scope is kept, because evidence may point at it,
 * and marked disabled so the health page can say so.
 */
async function disableRepos(tx: Tx, sourceId: string, repoIds: number[]) {
  if (!repoIds.length) return;
  await tx
    .update(schema.sourceScope)
    .set({ hookStatus: "disabled", hookCheckedAt: new Date() })
    .where(
      and(
        eq(schema.sourceScope.sourceId, sourceId),
        eq(schema.sourceScope.kind, "repo"),
        inArray(schema.sourceScope.externalId, repoIds.map(String)),
      ),
    );
}

type Payload = {
  action?: string;
  installation?: { id?: number; account?: Account };
  repositories?: RepoRef[];
  repositories_added?: RepoRef[];
  repositories_removed?: RepoRef[];
  repository?: RepoRef & { owner?: Account };
};

export type DeliveryInput = {
  organizationId: string;
  deliveryId: string;
  eventType: string;
  headers: Record<string, string>;
  payload: unknown;
};

export type DeliveryResult =
  | { stored: true; duplicate: boolean; sourceId: string }
  | { stored: false; reason: "no_installation" };

/** Applies what a delivery says about installations and repositories, then keeps the delivery. */
export async function recordDelivery(db: Db, input: DeliveryInput): Promise<DeliveryResult> {
  const p = (input.payload ?? {}) as Payload;
  const installationId = p.installation?.id;
  if (typeof installationId !== "number") return { stored: false, reason: "no_installation" };

  return withOrg({ db, organizationId: input.organizationId }, async (tx) => {
    let source: typeof schema.source.$inferSelect;
    if (input.eventType === "installation") {
      const status =
        p.action === "deleted" || p.action === "suspend"
          ? "paused"
          : p.action === "created" || p.action === "unsuspend"
            ? "active"
            : undefined;
      source = await ensureSource(
        tx,
        input.organizationId,
        installationId,
        p.installation?.account,
        status,
      );
      if (p.action === "created" && p.repositories)
        await upsertRepos(tx, source.organizationId, source.id, p.repositories);
    } else {
      source = await ensureSource(
        tx,
        input.organizationId,
        installationId,
        input.eventType === "installation_repositories" ? p.installation?.account : undefined,
      );
      if (input.eventType === "installation_repositories") {
        await upsertRepos(tx, source.organizationId, source.id, p.repositories_added ?? []);
        await disableRepos(
          tx,
          source.id,
          (p.repositories_removed ?? []).map((r) => r.id),
        );
      } else if (
        input.eventType === "repository" &&
        p.repository &&
        ["renamed", "transferred", "edited"].includes(p.action ?? "")
      ) {
        // Names and URLs are mutable attributes; the repository ID is what we key on.
        await upsertRepos(tx, source.organizationId, source.id, [p.repository]);
      }
    }

    const inserted = await tx
      .insert(schema.rawDelivery)
      .values({
        organizationId: input.organizationId,
        sourceId: source.id,
        deliveryId: input.deliveryId,
        eventType: input.eventType,
        headers: input.headers,
        payload: input.payload as object,
      })
      .onConflictDoNothing({ target: [schema.rawDelivery.sourceId, schema.rawDelivery.deliveryId] })
      .returning({ id: schema.rawDelivery.id });
    return { stored: true, duplicate: inserted.length === 0, sourceId: source.id } as const;
  });
}

export type SyncResult = { installations: number; repos: number };

/**
 * Asks GitHub which installations and repositories the app has, and records them. Covers
 * deliveries that never arrived, such as an install made before the webhook URL worked. It adds
 * and refreshes; it does not disable anything it does not see, which webhooks handle.
 */
export async function syncInstallations(
  db: Db,
  organizationId: string,
  creds: AppCredentials,
  f?: typeof fetch,
): Promise<SyncResult> {
  const installations = await listInstallations(creds, f);
  let repos = 0;
  for (const inst of installations) {
    const token = await createInstallationToken(creds, inst.id, f);
    const list = await listInstallationRepos(token, f);
    repos += list.length;
    await withOrg({ db, organizationId }, async (tx) => {
      const source = await ensureSource(
        tx,
        organizationId,
        inst.id,
        inst.account,
        inst.suspended_at ? "paused" : "active",
      );
      await upsertRepos(tx, source.organizationId, source.id, list);
    });
  }
  return { installations: installations.length, repos };
}
