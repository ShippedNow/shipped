import { schema, sql } from "@shipped/db";
import { eq } from "@shipped/db/orm";
import { z } from "zod";
import { audit, findOrganization, type Organization, requireOrganization } from "./base";
import { assertAdmin, conflict, invalid, type PlanningContext, PlanningError } from "./context";
import { diff, parse, requiredText, versionField } from "./fields";
import { KEY_PREFIX_PATTERN, NAME_MAX } from "./rules";

const ORG_SETUP_LOCK = 7_301_002;

const prefixField = z
  .string({ error: "Enter a key prefix." })
  .trim()
  .toUpperCase()
  .regex(KEY_PREFIX_PATTERN, {
    error: "Use 2 to 6 letters or digits, starting with a letter, like SHP.",
  });

const setupInput = z.object({
  name: requiredText("name", NAME_MAX),
  featureKeyPrefix: prefixField,
});

const updateInput = z.object({
  version: versionField,
  name: requiredText("name", NAME_MAX).optional(),
  featureKeyPrefix: prefixField.optional(),
});

export type { Organization };
export { findOrganization, requireOrganization };

function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return slug || "org";
}

/** Whether any feature or initiative key has been issued, which fixes the prefix. */
export function keysIssued(org: Organization): boolean {
  return org.nextFeatureNumber > 1 || org.nextInitiativeNumber > 1;
}

/** Creates the instance's one organization. Admin only, and only once. */
export async function setupOrganization(
  ctx: PlanningContext,
  input: unknown,
): Promise<Organization> {
  assertAdmin(ctx);
  const data = parse(setupInput, input);
  return ctx.db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${ORG_SETUP_LOCK})`);
    if (await findOrganization(tx))
      throw new PlanningError("conflict", "This instance already has an organization.");
    const [org] = await tx
      .insert(schema.organization)
      .values({
        name: data.name,
        slug: slugify(data.name),
        featureKeyPrefix: data.featureKeyPrefix,
      })
      .returning();
    if (!org) throw new Error("organization insert returned nothing");
    await audit(tx, ctx, {
      organizationId: org.id,
      action: "create",
      subjectType: "organization",
      subjectId: org.id,
      after: { name: org.name, featureKeyPrefix: org.featureKeyPrefix },
    });
    return org;
  });
}

export async function updateOrganization(
  ctx: PlanningContext,
  input: unknown,
): Promise<Organization> {
  assertAdmin(ctx);
  const data = parse(updateInput, input);
  return ctx.db.transaction(async (tx) => {
    const current = await requireOrganization(tx);
    const [locked] = await tx
      .select()
      .from(schema.organization)
      .where(eq(schema.organization.id, current.id))
      .for("update");
    if (!locked) throw new Error("organization vanished");
    if (locked.version !== data.version) throw conflict("organization");
    if (
      data.featureKeyPrefix !== undefined &&
      data.featureKeyPrefix !== locked.featureKeyPrefix &&
      keysIssued(locked)
    )
      throw invalid(
        "featureKeyPrefix",
        "Keys have already been issued with this prefix, so it can no longer change.",
      );

    const next = {
      name: data.name ?? locked.name,
      featureKeyPrefix: data.featureKeyPrefix ?? locked.featureKeyPrefix,
    };
    const changes = diff(locked, next);
    if (!changes) return locked;
    const [org] = await tx
      .update(schema.organization)
      .set({ ...next, version: locked.version + 1 })
      .where(eq(schema.organization.id, locked.id))
      .returning();
    if (!org) throw new Error("organization update returned nothing");
    await audit(tx, ctx, {
      organizationId: org.id,
      action: "update",
      subjectType: "organization",
      subjectId: org.id,
      ...changes,
    });
    return org;
  });
}
