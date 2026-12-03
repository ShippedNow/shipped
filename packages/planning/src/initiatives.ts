import { schema } from "@shipped/db";
import { and, asc, eq, getColumns, inArray, isNull, sql } from "@shipped/db/orm";
import { z } from "zod";
import {
  actionFor,
  archivedValue,
  audit,
  defined,
  type Executor,
  type OrgScope,
  requireOrganization,
  type Tx,
  withOrg,
} from "./base";
import {
  assertCanEditPlanning,
  conflict,
  invalid,
  notFound,
  type PlanningContext,
} from "./context";
import {
  diff,
  idList,
  optionalBoolean,
  optionalDate,
  optionalId,
  optionalText,
  parse,
  requiredText,
  versionField,
} from "./fields";
import { checkGoalIds, checkOwner, checkRef } from "./refs";
import { formatInitiativeKey, LONG_TEXT_MAX, TITLE_MAX } from "./rules";

export type Initiative = typeof schema.initiative.$inferSelect;

const t = schema.initiative;

const fields = {
  title: requiredText("title", TITLE_MAX),
  description: optionalText("description", LONG_TEXT_MAX),
  ownerId: optionalId("owner"),
  leadGroupId: optionalId("lead group"),
  targetStart: optionalDate("target start"),
  targetEnd: optionalDate("target end"),
  goalIds: idList("goal"),
};

const createInput = z.object(fields);
const updateInput = z.object({
  id: z.uuid(),
  version: versionField,
  ...fields,
  title: fields.title.optional(),
  archived: optionalBoolean,
});

export type InitiativeRow = Initiative & {
  leadGroupKey: string | null;
  leadGroupName: string | null;
  ownerName: string | null;
  featureCount: number;
};

function selectInitiatives(db: Executor) {
  return db
    .select({
      ...getColumns(t),
      leadGroupKey: schema.productGroup.key,
      leadGroupName: schema.productGroup.name,
      ownerName: schema.user.name,
      featureCount: sql<number>`(select count(*)::int from feature f where f.initiative_id = ${t.id} and f.archived_at is null)`,
    })
    .from(t)
    .leftJoin(schema.productGroup, eq(schema.productGroup.id, t.leadGroupId))
    .leftJoin(schema.user, eq(schema.user.id, t.ownerId));
}

export async function listInitiatives(
  scope: OrgScope,
  options: { includeArchived?: boolean; goalId?: string } = {},
): Promise<InitiativeRow[]> {
  return withOrg(scope, async (db) => {
    const org = { id: scope.organizationId };
    return selectInitiatives(db)
      .where(
        and(
          eq(t.organizationId, org.id),
          options.includeArchived ? undefined : isNull(t.archivedAt),
          options.goalId
            ? inArray(
                t.id,
                db
                  .select({ id: schema.initiativeGoal.initiativeId })
                  .from(schema.initiativeGoal)
                  .where(eq(schema.initiativeGoal.goalId, options.goalId)),
              )
            : undefined,
        ),
      )
      .orderBy(sql`${t.targetEnd} asc nulls last`, asc(t.title));
  });
}

export async function getInitiativeByKey(
  scope: OrgScope,
  key: string,
): Promise<InitiativeRow | null> {
  return withOrg(scope, async (db) => {
    const org = { id: scope.organizationId };
    const [row] = await selectInitiatives(db).where(
      and(eq(t.organizationId, org.id), eq(t.key, key.toUpperCase())),
    );
    return row ?? null;
  });
}

/** The goals an initiative serves (initiative_goal). */
export async function listInitiativeGoalIds(
  scope: OrgScope,
  initiativeId: string,
): Promise<string[]> {
  return withOrg(scope, async (db) => {
    const rows = await db
      .select({ goalId: schema.initiativeGoal.goalId })
      .from(schema.initiativeGoal)
      .where(eq(schema.initiativeGoal.initiativeId, initiativeId));
    return rows.map((r) => r.goalId);
  });
}

function assertDatesOrdered(start: string | null | undefined, end: string | null | undefined) {
  if (start && end && start > end)
    throw invalid("targetEnd", "The target end is before the target start.");
}

async function issueInitiativeKey(tx: Tx, organizationId: string): Promise<string> {
  const [row] = await tx
    .update(schema.organization)
    .set({ nextInitiativeNumber: sql`${schema.organization.nextInitiativeNumber} + 1` })
    .where(eq(schema.organization.id, organizationId))
    .returning({
      n: schema.organization.nextInitiativeNumber,
      prefix: schema.organization.featureKeyPrefix,
    });
  if (!row) throw new Error("organization vanished while issuing a key");
  return formatInitiativeKey(row.prefix, row.n - 1);
}

async function setGoals(tx: Tx, organizationId: string, initiativeId: string, goalIds: string[]) {
  await tx
    .delete(schema.initiativeGoal)
    .where(eq(schema.initiativeGoal.initiativeId, initiativeId));
  const unique = [...new Set(goalIds)];
  if (unique.length)
    await tx
      .insert(schema.initiativeGoal)
      .values(unique.map((goalId) => ({ organizationId, initiativeId, goalId })));
}

export async function createInitiative(ctx: PlanningContext, input: unknown): Promise<Initiative> {
  const data = parse(createInput, input);
  assertCanEditPlanning(ctx, data.leadGroupId);
  assertDatesOrdered(data.targetStart, data.targetEnd);
  return withOrg(ctx, async (tx) => {
    const org = await requireOrganization(tx, ctx.organizationId);
    await checkRef(
      tx,
      schema.productGroup,
      org.id,
      data.leadGroupId,
      "leadGroupId",
      "product group",
    );
    await checkOwner(tx, org.id, data.ownerId);
    const goalIds = data.goalIds ?? [];
    await checkGoalIds(tx, org.id, goalIds, "goalIds");
    const key = await issueInitiativeKey(tx, org.id);
    const [row] = await tx
      .insert(t)
      .values({
        organizationId: org.id,
        key,
        title: data.title,
        description: data.description ?? null,
        ownerId: data.ownerId ?? null,
        leadGroupId: data.leadGroupId ?? null,
        targetStart: data.targetStart ?? null,
        targetEnd: data.targetEnd ?? null,
      })
      .returning();
    if (!row) throw new Error("initiative insert returned nothing");
    await setGoals(tx, org.id, row.id, goalIds);
    await audit(tx, ctx, {
      organizationId: org.id,
      action: "create",
      subjectType: "initiative",
      subjectId: row.id,
      after: {
        key: row.key,
        title: row.title,
        ownerId: row.ownerId,
        leadGroupId: row.leadGroupId,
        targetStart: row.targetStart,
        targetEnd: row.targetEnd,
        goalIds,
      },
    });
    return row;
  });
}

export async function updateInitiative(ctx: PlanningContext, input: unknown): Promise<Initiative> {
  const data = parse(updateInput, input);
  return withOrg(ctx, async (tx) => {
    const org = await requireOrganization(tx, ctx.organizationId);
    const [current] = await tx
      .select()
      .from(t)
      .where(and(eq(t.id, data.id), eq(t.organizationId, org.id)))
      .for("update");
    if (!current) throw notFound("initiative");
    assertCanEditPlanning(ctx, current.leadGroupId);
    if (current.version !== data.version) throw conflict("initiative");

    assertDatesOrdered(
      data.targetStart === undefined ? current.targetStart : data.targetStart,
      data.targetEnd === undefined ? current.targetEnd : data.targetEnd,
    );
    await checkRef(
      tx,
      schema.productGroup,
      org.id,
      data.leadGroupId,
      "leadGroupId",
      "product group",
      {
        unchanged: data.leadGroupId === current.leadGroupId,
      },
    );
    if (data.ownerId !== current.ownerId) await checkOwner(tx, org.id, data.ownerId);

    const currentGoalIds = await listInitiativeGoalIds(
      { db: tx, organizationId: org.id },
      current.id,
    );
    if (data.goalIds) await checkGoalIds(tx, org.id, data.goalIds, "goalIds");

    const next = defined({
      title: data.title,
      description: data.description,
      ownerId: data.ownerId,
      leadGroupId: data.leadGroupId,
      targetStart: data.targetStart,
      targetEnd: data.targetEnd,
      archivedAt: archivedValue(data.archived, current.archivedAt),
    });
    const changes = diff(
      { ...current, goalIds: currentGoalIds },
      { ...next, ...(data.goalIds ? { goalIds: [...new Set(data.goalIds)] } : {}) },
    );
    if (!changes) return current;

    if ("goalIds" in changes.after) await setGoals(tx, org.id, current.id, data.goalIds ?? []);
    const [row] = await tx
      .update(t)
      .set({ ...next, version: current.version + 1 })
      .where(eq(t.id, current.id))
      .returning();
    if (!row) throw new Error("initiative update returned nothing");
    await audit(tx, ctx, {
      organizationId: org.id,
      action: actionFor(changes.after, data.archived),
      subjectType: "initiative",
      subjectId: row.id,
      ...changes,
    });
    return row;
  });
}
