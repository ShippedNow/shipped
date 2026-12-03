import { schema, sql } from "@shipped/db";
import { and, asc, eq, getColumns, isNull } from "@shipped/db/orm";
import { z } from "zod";
import {
  actionFor,
  archivedValue,
  audit,
  defined,
  type Executor,
  type OrgScope,
  requireOrganization,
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
  optionalBoolean,
  optionalId,
  optionalText,
  parse,
  requiredText,
  versionField,
} from "./fields";
import { checkOwner, checkRef } from "./refs";
import { TIME_FRAME_MAX, TITLE_MAX } from "./rules";

export type Goal = typeof schema.goal.$inferSelect;

const t = schema.goal;

const fields = {
  title: requiredText("title", TITLE_MAX),
  timeFrame: optionalText("time frame", TIME_FRAME_MAX),
  productGroupId: optionalId("product group"),
  parentGoalId: optionalId("parent goal"),
  ownerId: optionalId("owner"),
};

const createInput = z.object(fields);
const updateInput = z.object({
  id: z.uuid(),
  version: versionField,
  ...fields,
  title: fields.title.optional(),
  archived: optionalBoolean,
});

export type GoalRow = Goal & {
  productGroupKey: string | null;
  productGroupName: string | null;
  ownerName: string | null;
};

function selectGoals(db: Executor) {
  return db
    .select({
      ...getColumns(t),
      productGroupKey: schema.productGroup.key,
      productGroupName: schema.productGroup.name,
      ownerName: schema.user.name,
    })
    .from(t)
    .leftJoin(schema.productGroup, eq(schema.productGroup.id, t.productGroupId))
    .leftJoin(schema.user, eq(schema.user.id, t.ownerId));
}

export async function listGoals(
  scope: OrgScope,
  options: { includeArchived?: boolean; productGroupId?: string | null } = {},
): Promise<GoalRow[]> {
  return withOrg(scope, async (db) => {
    const org = { id: scope.organizationId };
    return selectGoals(db)
      .where(
        and(
          eq(t.organizationId, org.id),
          options.includeArchived ? undefined : isNull(t.archivedAt),
          options.productGroupId === undefined
            ? undefined
            : options.productGroupId === null
              ? isNull(t.productGroupId)
              : eq(t.productGroupId, options.productGroupId),
        ),
      )
      .orderBy(asc(t.title));
  });
}

export async function getGoal(scope: OrgScope, id: string): Promise<GoalRow | null> {
  return withOrg(scope, async (db) => {
    const org = { id: scope.organizationId };
    const [row] = await selectGoals(db).where(and(eq(t.id, id), eq(t.organizationId, org.id)));
    return row ?? null;
  });
}

/** Refuses a parent that is the goal itself or one of its descendants. */
async function assertNoCycle(tx: Executor, goalId: string, parentId: string) {
  if (goalId === parentId) throw invalid("parentGoalId", "A goal cannot be its own parent.");
  const result = await tx.execute<{ found: boolean }>(sql`
    with recursive up(id, depth) as (
      select ${parentId}::uuid, 0
      union all
      select g.parent_goal_id, up.depth + 1 from goal g join up on g.id = up.id
      where g.parent_goal_id is not null and up.depth < 100
    )
    select exists(select 1 from up where id = ${goalId}::uuid) as found`);
  if (result.rows[0]?.found)
    throw invalid("parentGoalId", "That parent sits under this goal, which would make a loop.");
}

export async function createGoal(ctx: PlanningContext, input: unknown): Promise<Goal> {
  const data = parse(createInput, input);
  assertCanEditPlanning(ctx, data.productGroupId);
  return withOrg(ctx, async (tx) => {
    const org = await requireOrganization(tx, ctx.organizationId);
    await checkRef(
      tx,
      schema.productGroup,
      org.id,
      data.productGroupId,
      "productGroupId",
      "product group",
    );
    await checkRef(tx, t, org.id, data.parentGoalId, "parentGoalId", "parent goal");
    await checkOwner(tx, org.id, data.ownerId);
    const [row] = await tx
      .insert(t)
      .values({
        organizationId: org.id,
        title: data.title,
        timeFrame: data.timeFrame ?? null,
        productGroupId: data.productGroupId ?? null,
        parentGoalId: data.parentGoalId ?? null,
        ownerId: data.ownerId ?? null,
      })
      .returning();
    if (!row) throw new Error("goal insert returned nothing");
    await audit(tx, ctx, {
      organizationId: org.id,
      action: "create",
      subjectType: "goal",
      subjectId: row.id,
      after: {
        title: row.title,
        timeFrame: row.timeFrame,
        productGroupId: row.productGroupId,
        parentGoalId: row.parentGoalId,
        ownerId: row.ownerId,
      },
    });
    return row;
  });
}

export async function updateGoal(ctx: PlanningContext, input: unknown): Promise<Goal> {
  const data = parse(updateInput, input);
  return withOrg(ctx, async (tx) => {
    const org = await requireOrganization(tx, ctx.organizationId);
    const [current] = await tx
      .select()
      .from(t)
      .where(and(eq(t.id, data.id), eq(t.organizationId, org.id)))
      .for("update");
    if (!current) throw notFound("goal");
    assertCanEditPlanning(ctx, current.productGroupId);
    if (current.version !== data.version) throw conflict("goal");

    await checkRef(
      tx,
      schema.productGroup,
      org.id,
      data.productGroupId,
      "productGroupId",
      "product group",
      {
        unchanged: data.productGroupId === current.productGroupId,
      },
    );
    if (data.parentGoalId) {
      await checkRef(tx, t, org.id, data.parentGoalId, "parentGoalId", "parent goal", {
        unchanged: data.parentGoalId === current.parentGoalId,
      });
      if (data.parentGoalId !== current.parentGoalId)
        await assertNoCycle(tx, current.id, data.parentGoalId);
    }
    if (data.ownerId !== current.ownerId) await checkOwner(tx, org.id, data.ownerId);

    const next = defined({
      title: data.title,
      timeFrame: data.timeFrame,
      productGroupId: data.productGroupId,
      parentGoalId: data.parentGoalId,
      ownerId: data.ownerId,
      archivedAt: archivedValue(data.archived, current.archivedAt),
    });
    const changes = diff(current, next);
    if (!changes) return current;
    const [row] = await tx
      .update(t)
      .set({ ...next, version: current.version + 1 })
      .where(eq(t.id, current.id))
      .returning();
    if (!row) throw new Error("goal update returned nothing");
    await audit(tx, ctx, {
      organizationId: org.id,
      action: actionFor(changes.after, data.archived),
      subjectType: "goal",
      subjectId: row.id,
      ...changes,
    });
    return row;
  });
}
