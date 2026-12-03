import { schema } from "@shipped/db";
import { and, asc, count, eq, getColumns, isNull, sql } from "@shipped/db/orm";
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
  optionalDate,
  parse,
  requiredId,
  requiredText,
  versionField,
} from "./fields";
import { checkRef } from "./refs";
import { NAME_MAX } from "./rules";

export type Release = typeof schema.release.$inferSelect;

const t = schema.release;

const createInput = z.object({
  name: requiredText("name", NAME_MAX),
  productGroupId: requiredId("product group"),
  targetDate: optionalDate("target date"),
});

const updateInput = z.object({
  id: z.uuid(),
  version: versionField,
  name: requiredText("name", NAME_MAX).optional(),
  productGroupId: requiredId("product group").optional(),
  targetDate: optionalDate("target date"),
  archived: optionalBoolean,
});

export type ReleaseRow = Release & {
  productGroupKey: string;
  productGroupName: string;
  featureCount: number;
};

function selectReleases(db: Executor) {
  return db
    .select({
      ...getColumns(t),
      productGroupKey: schema.productGroup.key,
      productGroupName: schema.productGroup.name,
      featureCount: sql<number>`(select count(*)::int from feature f where f.release_id = ${t.id} and f.archived_at is null)`,
    })
    .from(t)
    .innerJoin(schema.productGroup, eq(schema.productGroup.id, t.productGroupId));
}

export async function listReleases(
  scope: OrgScope,
  options: { includeArchived?: boolean; productGroupId?: string } = {},
): Promise<ReleaseRow[]> {
  return withOrg(scope, async (db) => {
    const org = { id: scope.organizationId };
    return selectReleases(db)
      .where(
        and(
          eq(t.organizationId, org.id),
          options.includeArchived ? undefined : isNull(t.archivedAt),
          options.productGroupId ? eq(t.productGroupId, options.productGroupId) : undefined,
        ),
      )
      .orderBy(sql`${t.targetDate} asc nulls last`, asc(t.name));
  });
}

export async function getRelease(scope: OrgScope, id: string): Promise<ReleaseRow | null> {
  return withOrg(scope, async (db) => {
    const org = { id: scope.organizationId };
    const [row] = await selectReleases(db).where(and(eq(t.id, id), eq(t.organizationId, org.id)));
    return row ?? null;
  });
}

export async function createRelease(ctx: PlanningContext, input: unknown): Promise<Release> {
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
    const [row] = await tx
      .insert(t)
      .values({
        organizationId: org.id,
        name: data.name,
        productGroupId: data.productGroupId,
        targetDate: data.targetDate ?? null,
      })
      .returning();
    if (!row) throw new Error("release insert returned nothing");
    await audit(tx, ctx, {
      organizationId: org.id,
      action: "create",
      subjectType: "release",
      subjectId: row.id,
      after: { name: row.name, productGroupId: row.productGroupId, targetDate: row.targetDate },
    });
    return row;
  });
}

export async function updateRelease(ctx: PlanningContext, input: unknown): Promise<Release> {
  const data = parse(updateInput, input);
  return withOrg(ctx, async (tx) => {
    const org = await requireOrganization(tx, ctx.organizationId);
    const [current] = await tx
      .select()
      .from(t)
      .where(and(eq(t.id, data.id), eq(t.organizationId, org.id)))
      .for("update");
    if (!current) throw notFound("release");
    assertCanEditPlanning(ctx, current.productGroupId);
    if (current.version !== data.version) throw conflict("release");

    if (data.productGroupId && data.productGroupId !== current.productGroupId) {
      assertCanEditPlanning(ctx, data.productGroupId);
      await checkRef(
        tx,
        schema.productGroup,
        org.id,
        data.productGroupId,
        "productGroupId",
        "product group",
      );
      // A feature's release must be in the feature's group, so a release with features stays put.
      const [features] = await tx
        .select({ n: count() })
        .from(schema.feature)
        .where(eq(schema.feature.releaseId, current.id));
      if ((features?.n ?? 0) > 0)
        throw invalid(
          "productGroupId",
          `This release has ${features?.n} features in its group. Move them to another release first.`,
        );
    }

    const next = defined({
      name: data.name,
      productGroupId: data.productGroupId,
      targetDate: data.targetDate,
      archivedAt: archivedValue(data.archived, current.archivedAt),
    });
    const changes = diff(current, next);
    if (!changes) return current;
    const [row] = await tx
      .update(t)
      .set({ ...next, version: current.version + 1 })
      .where(eq(t.id, current.id))
      .returning();
    if (!row) throw new Error("release update returned nothing");
    await audit(tx, ctx, {
      organizationId: org.id,
      action: actionFor(changes.after, data.archived),
      subjectType: "release",
      subjectId: row.id,
      ...changes,
    });
    return row;
  });
}
