import { type Executor, type OrgScope, schema, type Tx, withOrg } from "@shipped/db";
import { eq } from "@shipped/db/orm";
import type { PlanningContext } from "./context";

export type { Executor, OrgScope, Tx };
export { withOrg };

export type Organization = typeof schema.organization.$inferSelect;

/**
 * The scope's organization, read inside an open withOrg transaction. Row-level security means
 * it can only ever be the organization the transaction was opened for.
 */
export async function requireOrganization(
  tx: Executor,
  organizationId: string,
): Promise<Organization> {
  const [org] = await tx
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.id, organizationId));
  if (!org) throw new Error(`organization ${organizationId} is not visible in this transaction`);
  return org;
}

/** The organization a scope points at. */
export async function getOrganization(scope: OrgScope): Promise<Organization> {
  return withOrg(scope, (tx) => requireOrganization(tx, scope.organizationId));
}

export type AuditEntry = {
  organizationId: string;
  action: "create" | "update" | "archive" | "restore" | "link" | "unlink";
  subjectType:
    | "organization"
    | "member"
    | "product_group"
    | "goal"
    | "initiative"
    | "release"
    | "feature";
  subjectId: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
};

/** Every planning write calls this inside its transaction (ADM-3). */
export async function audit(
  tx: Executor,
  ctx: Pick<PlanningContext, "actor" | "client">,
  entry: AuditEntry,
) {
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
