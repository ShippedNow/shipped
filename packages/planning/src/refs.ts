import { schema } from "@shipped/db";
import { and, eq, inArray } from "@shipped/db/orm";
import { type Executor, type OrgScope, withOrg } from "./base";
import { invalid } from "./context";

// Checks that a referenced row exists in the organization. A reference that is being newly set
// must not point at something archived; a reference left as it was may (archiving a release does
// not rewrite its features).

type RefTable =
  | typeof schema.productGroup
  | typeof schema.initiative
  | typeof schema.release
  | typeof schema.goal
  | typeof schema.feature;

export async function checkRef<T extends RefTable>(
  tx: Executor,
  table: T,
  organizationId: string,
  id: string | null | undefined,
  field: string,
  label: string,
  options: { unchanged?: boolean } = {},
): Promise<T["$inferSelect"] | null> {
  if (!id) return null;
  const rows = (await tx
    .select()
    .from(table as RefTable)
    .where(and(eq(table.id, id), eq(table.organizationId, organizationId)))) as T["$inferSelect"][];
  const row = rows[0];
  if (!row) throw invalid(field, `That ${label} does not exist.`);
  if (row.archivedAt && !options.unchanged) throw invalid(field, `That ${label} is archived.`);
  return row;
}

export async function checkGoalIds(
  tx: Executor,
  organizationId: string,
  ids: string[],
  field: string,
): Promise<void> {
  if (!ids.length) return;
  const rows = await tx
    .select({ id: schema.goal.id })
    .from(schema.goal)
    .where(and(inArray(schema.goal.id, ids), eq(schema.goal.organizationId, organizationId)));
  if (rows.length !== new Set(ids).size) throw invalid(field, "One of those goals does not exist.");
}

/** An owner must be a member of the organization, not just anyone with a login here. */
export async function checkOwner(
  tx: Executor,
  organizationId: string,
  id: string | null | undefined,
): Promise<void> {
  if (!id) return;
  const [row] = await tx
    .select({ id: schema.member.userId })
    .from(schema.member)
    .where(and(eq(schema.member.organizationId, organizationId), eq(schema.member.userId, id)));
  if (!row) throw invalid("ownerId", "That person is not in this organization.");
}

/** The organization's members, for owner pickers. Never everyone on the instance. */
export async function listPeople(scope: OrgScope): Promise<{ id: string; name: string }[]> {
  return withOrg(scope, (tx) =>
    tx
      .select({ id: schema.user.id, name: schema.user.name })
      .from(schema.member)
      .innerJoin(schema.user, eq(schema.user.id, schema.member.userId))
      .where(eq(schema.member.organizationId, scope.organizationId))
      .orderBy(schema.user.name),
  );
}
