import { schema } from "@shipped/db";
import { alias, and, asc, eq, getColumns, isNull, or, sql } from "@shipped/db/orm";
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
  optionalBoolean,
  optionalDate,
  optionalId,
  optionalText,
  parse,
  requiredId,
  requiredText,
  versionField,
} from "./fields";
import { checkOwner, checkRef } from "./refs";
import { formatFeatureKey, LONG_TEXT_MAX, TITLE_MAX } from "./rules";

export type Feature = typeof schema.feature.$inferSelect;

const t = schema.feature;

// Gates (PLN-3) are set through their own operation later, because a gate change needs a person.
const fields = {
  title: requiredText("title", TITLE_MAX),
  problem: optionalText("problem", LONG_TEXT_MAX),
  productGroupId: requiredId("product group"),
  initiativeId: optionalId("initiative"),
  releaseId: optionalId("release"),
  ownerId: optionalId("owner"),
  targetDate: optionalDate("target date"),
};

const createInput = z.object(fields);
const updateInput = z.object({
  id: z.uuid(),
  version: versionField,
  ...fields,
  title: fields.title.optional(),
  productGroupId: fields.productGroupId.optional(),
  archived: optionalBoolean,
});

export type FeatureRow = Feature & {
  productGroupKey: string;
  productGroupName: string;
  initiativeKey: string | null;
  initiativeTitle: string | null;
  releaseName: string | null;
  ownerName: string | null;
};

export type FeatureFilter = {
  includeArchived?: boolean;
  productGroupId?: string;
  initiativeId?: string;
  releaseId?: string;
};

function selectFeatures(db: Executor) {
  return db
    .select({
      ...getColumns(t),
      productGroupKey: schema.productGroup.key,
      productGroupName: schema.productGroup.name,
      initiativeKey: schema.initiative.key,
      initiativeTitle: schema.initiative.title,
      releaseName: schema.release.name,
      ownerName: schema.user.name,
    })
    .from(t)
    .innerJoin(schema.productGroup, eq(schema.productGroup.id, t.productGroupId))
    .leftJoin(schema.initiative, eq(schema.initiative.id, t.initiativeId))
    .leftJoin(schema.release, eq(schema.release.id, t.releaseId))
    .leftJoin(schema.user, eq(schema.user.id, t.ownerId));
}

export async function listFeatures(
  scope: OrgScope,
  filter: FeatureFilter = {},
): Promise<FeatureRow[]> {
  return withOrg(scope, async (db) => {
    const org = { id: scope.organizationId };
    return selectFeatures(db)
      .where(
        and(
          eq(t.organizationId, org.id),
          filter.includeArchived ? undefined : isNull(t.archivedAt),
          filter.productGroupId ? eq(t.productGroupId, filter.productGroupId) : undefined,
          filter.initiativeId ? eq(t.initiativeId, filter.initiativeId) : undefined,
          filter.releaseId ? eq(t.releaseId, filter.releaseId) : undefined,
        ),
      )
      .orderBy(sql`${t.targetDate} asc nulls last`, asc(t.createdAt));
  });
}

/** Finds a feature by its key or by one of its aliases (an Aha reference, say). */
export async function getFeatureByKey(scope: OrgScope, key: string): Promise<FeatureRow | null> {
  return withOrg(scope, async (db) => {
    const org = { id: scope.organizationId };
    const k = key.trim().toUpperCase();
    const [row] = await selectFeatures(db).where(
      and(
        eq(t.organizationId, org.id),
        or(
          eq(t.key, k),
          sql`${t.id} in (select feature_id from feature_key_alias where organization_id = ${org.id} and upper(alias) = ${k})`,
        ),
      ),
    );
    return row ?? null;
  });
}

export async function getFeature(scope: OrgScope, id: string): Promise<FeatureRow | null> {
  return withOrg(scope, async (db) => {
    const org = { id: scope.organizationId };
    const [row] = await selectFeatures(db).where(and(eq(t.id, id), eq(t.organizationId, org.id)));
    return row ?? null;
  });
}

/** Feature keys are issued from a counter on the organization row, inside the creating transaction. */
async function issueFeatureKey(tx: Tx, organizationId: string): Promise<string> {
  const [row] = await tx
    .update(schema.organization)
    .set({ nextFeatureNumber: sql`${schema.organization.nextFeatureNumber} + 1` })
    .where(eq(schema.organization.id, organizationId))
    .returning({
      n: schema.organization.nextFeatureNumber,
      prefix: schema.organization.featureKeyPrefix,
    });
  if (!row) throw new Error("organization vanished while issuing a key");
  return formatFeatureKey(row.prefix, row.n - 1);
}

async function checkRelease(
  tx: Executor,
  organizationId: string,
  releaseId: string | null | undefined,
  productGroupId: string,
  unchanged: boolean,
) {
  const rel = await checkRef(
    tx,
    schema.release,
    organizationId,
    releaseId,
    "releaseId",
    "release",
    {
      unchanged,
    },
  );
  if (rel && rel.productGroupId !== productGroupId)
    throw invalid(
      "releaseId",
      "That release belongs to another product group. Pick one of this group's releases, or none.",
    );
}

export async function createFeature(ctx: PlanningContext, input: unknown): Promise<Feature> {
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
    await checkRef(tx, schema.initiative, org.id, data.initiativeId, "initiativeId", "initiative");
    await checkRelease(tx, org.id, data.releaseId, data.productGroupId, false);
    await checkOwner(tx, org.id, data.ownerId);
    const key = await issueFeatureKey(tx, org.id);
    const [row] = await tx
      .insert(t)
      .values({
        organizationId: org.id,
        key,
        title: data.title,
        problem: data.problem ?? null,
        productGroupId: data.productGroupId,
        initiativeId: data.initiativeId ?? null,
        releaseId: data.releaseId ?? null,
        ownerId: data.ownerId ?? null,
        targetDate: data.targetDate ?? null,
      })
      .returning();
    if (!row) throw new Error("feature insert returned nothing");
    await audit(tx, ctx, {
      organizationId: org.id,
      action: "create",
      subjectType: "feature",
      subjectId: row.id,
      after: {
        key: row.key,
        title: row.title,
        productGroupId: row.productGroupId,
        initiativeId: row.initiativeId,
        releaseId: row.releaseId,
        ownerId: row.ownerId,
        targetDate: row.targetDate,
      },
    });
    return row;
  });
}

export async function updateFeature(ctx: PlanningContext, input: unknown): Promise<Feature> {
  const data = parse(updateInput, input);
  return withOrg(ctx, async (tx) => {
    const org = await requireOrganization(tx, ctx.organizationId);
    const [current] = await tx
      .select()
      .from(t)
      .where(and(eq(t.id, data.id), eq(t.organizationId, org.id)))
      .for("update");
    if (!current) throw notFound("feature");
    assertCanEditPlanning(ctx, current.productGroupId);
    if (current.version !== data.version) throw conflict("feature");

    const groupId = data.productGroupId ?? current.productGroupId;
    if (groupId !== current.productGroupId) {
      assertCanEditPlanning(ctx, groupId);
      await checkRef(tx, schema.productGroup, org.id, groupId, "productGroupId", "product group");
    }
    await checkRef(tx, schema.initiative, org.id, data.initiativeId, "initiativeId", "initiative", {
      unchanged: data.initiativeId === current.initiativeId,
    });
    const releaseId = data.releaseId === undefined ? current.releaseId : data.releaseId;
    await checkRelease(tx, org.id, releaseId, groupId, releaseId === current.releaseId);
    if (data.ownerId !== current.ownerId) await checkOwner(tx, org.id, data.ownerId);

    const next = defined({
      title: data.title,
      problem: data.problem,
      productGroupId: data.productGroupId,
      initiativeId: data.initiativeId,
      releaseId: data.releaseId,
      ownerId: data.ownerId,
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
    if (!row) throw new Error("feature update returned nothing");
    await audit(tx, ctx, {
      organizationId: org.id,
      action: actionFor(changes.after, data.archived),
      subjectType: "feature",
      subjectId: row.id,
      ...changes,
    });
    return row;
  });
}

// Dependencies ------------------------------------------------------------------------------

export type DependencyRow = {
  id: string;
  kind: "blocks" | "relates";
  note: string | null;
  /** Direction from the feature asked about: it blocks the other, is blocked by it, or relates. */
  direction: "blocks" | "blocked_by" | "relates";
  other: { id: string; key: string; title: string; archived: boolean };
};

const other = alias(schema.feature, "other_feature");

/** Every dependency touching a feature, described from that feature's side. */
export async function listDependencies(
  scope: OrgScope,
  featureId: string,
): Promise<DependencyRow[]> {
  return withOrg(scope, async (db) => {
    const d = schema.dependency;
    const outgoing = await db
      .select({
        id: d.id,
        kind: d.kind,
        note: d.note,
        oid: other.id,
        okey: other.key,
        otitle: other.title,
        oarch: other.archivedAt,
      })
      .from(d)
      .innerJoin(other, eq(other.id, d.toFeatureId))
      .where(eq(d.fromFeatureId, featureId));
    const incoming = await db
      .select({
        id: d.id,
        kind: d.kind,
        note: d.note,
        oid: other.id,
        okey: other.key,
        otitle: other.title,
        oarch: other.archivedAt,
      })
      .from(d)
      .innerJoin(other, eq(other.id, d.fromFeatureId))
      .where(eq(d.toFeatureId, featureId));
    const shape = (r: (typeof outgoing)[number], out: boolean): DependencyRow => ({
      id: r.id,
      kind: r.kind,
      note: r.note,
      direction: r.kind === "relates" ? "relates" : out ? "blocks" : "blocked_by",
      other: { id: r.oid, key: r.okey, title: r.otitle, archived: r.oarch !== null },
    });
    return [...outgoing.map((r) => shape(r, true)), ...incoming.map((r) => shape(r, false))];
  });
}

const addDependencyInput = z.object({
  featureId: z.uuid(),
  /** blocks: this feature blocks the other. blocked_by: the other blocks this one. */
  direction: z.enum(["blocks", "blocked_by", "relates"], { error: "Choose how they depend." }),
  otherKey: requiredText("feature key", 40),
  note: optionalText("note", 1_000),
});

/** Adds a dependency (MCP set_dependency, add). Refuses self-links, repeats and blocking loops. */
export async function addDependency(ctx: PlanningContext, input: unknown): Promise<DependencyRow> {
  const data = parse(addDependencyInput, input);
  return withOrg(ctx, async (tx) => {
    const org = await requireOrganization(tx, ctx.organizationId);
    const self = await checkRef(tx, t, org.id, data.featureId, "featureId", "feature", {
      unchanged: true,
    });
    if (!self) throw notFound("feature");
    assertCanEditPlanning(ctx, self.productGroupId);
    const otherRow = await getFeatureByKey({ db: tx, organizationId: org.id }, data.otherKey);
    if (!otherRow)
      throw invalid("otherKey", `No feature has the key ${data.otherKey.toUpperCase()}.`);
    if (otherRow.archivedAt) throw invalid("otherKey", `${otherRow.key} is archived.`);
    if (otherRow.id === self.id) throw invalid("otherKey", "A feature cannot depend on itself.");

    const kind = data.direction === "relates" ? "relates" : "blocks";
    const [from, to] =
      data.direction === "blocked_by" ? [otherRow.id, self.id] : [self.id, otherRow.id];

    // Serialize dependency writes so two concurrent adds cannot close a loop together.
    await tx.execute(sql`select pg_advisory_xact_lock(7301003, hashtext(${org.id}))`);

    const d = schema.dependency;
    const [existing] = await tx
      .select({ id: d.id })
      .from(d)
      .where(
        and(
          eq(d.kind, kind),
          kind === "relates"
            ? or(
                and(eq(d.fromFeatureId, from), eq(d.toFeatureId, to)),
                and(eq(d.fromFeatureId, to), eq(d.toFeatureId, from)),
              )
            : and(eq(d.fromFeatureId, from), eq(d.toFeatureId, to)),
        ),
      );
    if (existing) throw invalid("otherKey", `That dependency on ${otherRow.key} already exists.`);

    if (kind === "blocks") {
      // Adding from -> to closes a loop if `to` already blocks `from`, directly or through others.
      const loop = await tx.execute<{ found: boolean }>(sql`
        with recursive down(id, depth) as (
          select ${to}::uuid, 0
          union
          select dep.to_feature_id, down.depth + 1
          from dependency dep join down on dep.from_feature_id = down.id
          where dep.kind = 'blocks' and down.depth < 200
        )
        select exists(select 1 from down where id = ${from}::uuid) as found`);
      if (loop.rows[0]?.found)
        throw invalid(
          "otherKey",
          "That would make a loop: each feature would be waiting on the other.",
        );
    }

    const [row] = await tx
      .insert(d)
      .values({
        organizationId: org.id,
        fromFeatureId: from,
        toFeatureId: to,
        kind,
        note: data.note ?? null,
      })
      .returning();
    if (!row) throw new Error("dependency insert returned nothing");
    await audit(tx, ctx, {
      organizationId: org.id,
      action: "link",
      subjectType: "feature",
      subjectId: self.id,
      after: {
        dependencyId: row.id,
        direction: data.direction,
        other: otherRow.key,
        note: row.note,
      },
    });
    return {
      id: row.id,
      kind,
      note: row.note,
      direction: data.direction,
      other: { id: otherRow.id, key: otherRow.key, title: otherRow.title, archived: false },
    };
  });
}

const removeDependencyInput = z.object({ featureId: z.uuid(), dependencyId: z.uuid() });

/** Removes a dependency (MCP set_dependency, remove). Recorded against the feature it was removed from. */
export async function removeDependency(ctx: PlanningContext, input: unknown): Promise<void> {
  const data = parse(removeDependencyInput, input);
  await withOrg(ctx, async (tx) => {
    const org = await requireOrganization(tx, ctx.organizationId);
    const self = await checkRef(tx, t, org.id, data.featureId, "featureId", "feature", {
      unchanged: true,
    });
    if (!self) throw notFound("feature");
    assertCanEditPlanning(ctx, self.productGroupId);
    const deps = await listDependencies({ db: tx, organizationId: org.id }, self.id);
    const dep = deps.find((x) => x.id === data.dependencyId);
    if (!dep) throw notFound("dependency");
    await tx.delete(schema.dependency).where(eq(schema.dependency.id, dep.id));
    await audit(tx, ctx, {
      organizationId: org.id,
      action: "unlink",
      subjectType: "feature",
      subjectId: self.id,
      before: {
        dependencyId: dep.id,
        direction: dep.direction,
        other: dep.other.key,
        note: dep.note,
      },
    });
  });
}
