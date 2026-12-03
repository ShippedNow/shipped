import { type Db, schema } from "@shipped/db";
import { asc } from "@shipped/db/orm";
import { type PlanningContext, PlanningError } from "./context";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type Executor = Db | Tx;

export type Organization = typeof schema.organization.$inferSelect;

/** The instance's organization. There is one per instance today. */
export async function findOrganization(db: Executor): Promise<Organization | null> {
  const [org] = await db
    .select()
    .from(schema.organization)
    .orderBy(asc(schema.organization.createdAt))
    .limit(1);
  return org ?? null;
}

export async function requireOrganization(db: Executor): Promise<Organization> {
  const org = await findOrganization(db);
  if (!org)
    throw new PlanningError(
      "not_set_up",
      "This instance has no organization yet. An admin sets it up under Admin.",
    );
  return org;
}

export type AuditEntry = {
  organizationId: string;
  action: "create" | "update" | "archive" | "restore" | "link" | "unlink";
  subjectType: "organization" | "product_group" | "goal" | "initiative" | "release" | "feature";
  subjectId: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
};

/** Every planning write calls this inside its transaction (ADM-3). */
export async function audit(tx: Executor, ctx: PlanningContext, entry: AuditEntry) {
  await tx.insert(schema.auditLog).values({
    organizationId: entry.organizationId,
    actorId: ctx.actor.userId,
    actorName: ctx.actor.name,
    client: ctx.client,
    action: entry.action,
    subjectType: entry.subjectType,
    subjectId: entry.subjectId,
    before: entry.before ?? null,
    after: entry.after ?? null,
  });
}

/** archive/restore when only the archived flag changed, otherwise update. */
export function actionFor(
  changed: Record<string, unknown>,
  archived: boolean | undefined,
): "update" | "archive" | "restore" {
  const keys = Object.keys(changed);
  if (archived !== undefined && keys.length === 1 && keys[0] === "archivedAt")
    return archived ? "archive" : "restore";
  return "update";
}

/** Drops undefined values, so a patch only sets the fields it was given. */
export function defined<T extends Record<string, unknown>>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}

export function archivedValue(archived: boolean | undefined, current: Date | null) {
  if (archived === undefined) return undefined;
  if (archived) return current ?? new Date();
  return null;
}
