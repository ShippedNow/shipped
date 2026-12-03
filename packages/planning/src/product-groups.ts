import { schema } from "@shipped/db";
import { and, asc, count, eq, isNull, ne } from "@shipped/db/orm";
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
import { assertAdmin, conflict, invalid, notFound, type PlanningContext } from "./context";
import { diff, optionalBoolean, parse, requiredText, versionField } from "./fields";
import { GROUP_KEY_PATTERN, NAME_MAX } from "./rules";

export type ProductGroup = typeof schema.productGroup.$inferSelect;

const t = schema.productGroup;

const keyField = z.string({ error: "Enter a key." }).trim().toUpperCase().regex(GROUP_KEY_PATTERN, {
  error: "Use 2 to 10 letters or digits, starting with a letter, like PLAT.",
});

const createInput = z.object({ key: keyField, name: requiredText("name", NAME_MAX) });

const updateInput = z.object({
  id: z.uuid(),
  version: versionField,
  key: keyField.optional(),
  name: requiredText("name", NAME_MAX).optional(),
  archived: optionalBoolean,
});

export async function listProductGroups(
  scope: OrgScope,
  options: { includeArchived?: boolean } = {},
): Promise<ProductGroup[]> {
  return withOrg(scope, async (db) => {
    const org = { id: scope.organizationId };
    return db
      .select()
      .from(t)
      .where(
        and(
          eq(t.organizationId, org.id),
          options.includeArchived ? undefined : isNull(t.archivedAt),
        ),
      )
      .orderBy(asc(t.name));
  });
}

async function assertKeyFree(tx: Executor, organizationId: string, key: string, exceptId?: string) {
  const [taken] = await tx
    .select({ id: t.id })
    .from(t)
    .where(
      and(
        eq(t.organizationId, organizationId),
        eq(t.key, key),
        exceptId ? ne(t.id, exceptId) : undefined,
      ),
    );
  if (taken) throw invalid("key", `Another product group already uses the key ${key}.`);
}

export async function createProductGroup(
  ctx: PlanningContext,
  input: unknown,
): Promise<ProductGroup> {
  assertAdmin(ctx);
  const data = parse(createInput, input);
  return withOrg(ctx, async (tx) => {
    const org = await requireOrganization(tx, ctx.organizationId);
    await assertKeyFree(tx, org.id, data.key);
    const [row] = await tx
      .insert(t)
      .values({ organizationId: org.id, ...data })
      .returning();
    if (!row) throw new Error("product group insert returned nothing");
    await audit(tx, ctx, {
      organizationId: org.id,
      action: "create",
      subjectType: "product_group",
      subjectId: row.id,
      after: { key: row.key, name: row.name },
    });
    return row;
  });
}

export async function updateProductGroup(
  ctx: PlanningContext,
  input: unknown,
): Promise<ProductGroup> {
  assertAdmin(ctx);
  const data = parse(updateInput, input);
  return withOrg(ctx, async (tx) => {
    const org = await requireOrganization(tx, ctx.organizationId);
    const [current] = await tx
      .select()
      .from(t)
      .where(and(eq(t.id, data.id), eq(t.organizationId, org.id)))
      .for("update");
    if (!current) throw notFound("product group");
    if (current.version !== data.version) throw conflict("product group");
    if (data.key && data.key !== current.key) await assertKeyFree(tx, org.id, data.key, current.id);

    if (data.archived && !current.archivedAt) {
      const [features] = await tx
        .select({ n: count() })
        .from(schema.feature)
        .where(
          and(eq(schema.feature.productGroupId, current.id), isNull(schema.feature.archivedAt)),
        );
      const [releases] = await tx
        .select({ n: count() })
        .from(schema.release)
        .where(
          and(eq(schema.release.productGroupId, current.id), isNull(schema.release.archivedAt)),
        );
      const open = (features?.n ?? 0) + (releases?.n ?? 0);
      if (open > 0)
        throw invalid(
          "archived",
          `Move or archive this group's ${features?.n ?? 0} features and ${releases?.n ?? 0} releases first.`,
        );
    }

    const next = defined({
      key: data.key,
      name: data.name,
      archivedAt: archivedValue(data.archived, current.archivedAt),
    });
    const changes = diff(current, next);
    if (!changes) return current;
    const [row] = await tx
      .update(t)
      .set({ ...next, version: current.version + 1 })
      .where(eq(t.id, current.id))
      .returning();
    if (!row) throw new Error("product group update returned nothing");
    await audit(tx, ctx, {
      organizationId: org.id,
      action: actionFor(changes.after, data.archived),
      subjectType: "product_group",
      subjectId: row.id,
      ...changes,
    });
    return row;
  });
}
