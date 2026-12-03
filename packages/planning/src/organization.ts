import { schema, sql } from "@shipped/db";
import { eq } from "@shipped/db/orm";
import { z } from "zod";
import { audit, findOrganization, type Organization, requireOrganization } from "./base";
import { assertAdmin, conflict, invalid, type PlanningContext, PlanningError } from "./context";
import { diff, parse, requiredText, versionField } from "./fields";
import { KEY_PREFIX_PATTERN, LABEL_MAX, NAME_MAX } from "./rules";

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

const labelField = (label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z
      .string()
      .trim()
      .max(LABEL_MAX, { error: `Keep the ${label} under ${LABEL_MAX} characters.` })
      .regex(/^[\p{L}\p{N} &'-]+$/u, { error: `Use letters, digits and spaces for the ${label}.` })
      .nullable()
      .optional(),
  );

const updateInput = z.object({
  version: versionField,
  name: requiredText("name", NAME_MAX).optional(),
  featureKeyPrefix: prefixField.optional(),
  goalLabel: labelField("singular name"),
  goalLabelPlural: labelField("plural name"),
});

/** What the organization stores in its settings column. Every key is optional. */
export type OrganizationSettings = {
  labels?: { goal?: { singular: string; plural: string } };
  /** When an admin finished or skipped the first-run steps. */
  onboardedAt?: string;
};

export type Labels = { goal: string; goals: string };

export const DEFAULT_LABELS: Labels = { goal: "Goal", goals: "Goals" };

export function settingsOf(org: Organization | null): OrganizationSettings {
  return (org?.settings ?? {}) as OrganizationSettings;
}

/**
 * What this organization calls its records. Only goals can be renamed today (some teams say
 * objectives or outcomes); keys like SHP-142 and the API keep their fixed names.
 */
export function labelsFor(org: Organization | null): Labels {
  const goal = settingsOf(org).labels?.goal;
  return goal ? { goal: goal.singular, goals: goal.plural } : DEFAULT_LABELS;
}

export function isOnboarded(org: Organization | null): boolean {
  return Boolean(settingsOf(org).onboardedAt);
}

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

    const settings = settingsOf(locked);
    let goalLabels = settings.labels?.goal ?? null;
    if (data.goalLabel !== undefined || data.goalLabelPlural !== undefined) {
      const singular = data.goalLabel ?? null;
      const plural = data.goalLabelPlural ?? null;
      if (!singular !== !plural)
        throw invalid(
          singular ? "goalLabelPlural" : "goalLabel",
          "Give both the singular and the plural name, or leave both empty for the default.",
        );
      goalLabels =
        singular && plural && (singular !== DEFAULT_LABELS.goal || plural !== DEFAULT_LABELS.goals)
          ? { singular, plural }
          : null;
    }
    const next = {
      name: data.name ?? locked.name,
      featureKeyPrefix: data.featureKeyPrefix ?? locked.featureKeyPrefix,
      goalLabels,
    };
    const changes = diff({ ...locked, goalLabels: settings.labels?.goal ?? null }, next);
    if (!changes) return locked;
    const { labels: _old, ...rest } = settings;
    const nextSettings: OrganizationSettings = goalLabels
      ? { ...rest, labels: { goal: goalLabels } }
      : rest;
    const [org] = await tx
      .update(schema.organization)
      .set({
        name: next.name,
        featureKeyPrefix: next.featureKeyPrefix,
        settings: nextSettings,
        version: locked.version + 1,
      })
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

/**
 * Marks the first-run steps as done, so the app stops sending admins to them. Not versioned:
 * it only ever moves one way and touches nothing people edit.
 */
export async function completeOnboarding(ctx: PlanningContext): Promise<void> {
  assertAdmin(ctx);
  await ctx.db.transaction(async (tx) => {
    const org = await requireOrganization(tx);
    if (isOnboarded(org)) return;
    await tx
      .update(schema.organization)
      .set({
        settings: sql`${schema.organization.settings} || ${JSON.stringify({ onboardedAt: new Date().toISOString() })}::jsonb`,
      })
      .where(eq(schema.organization.id, org.id));
    await audit(tx, ctx, {
      organizationId: org.id,
      action: "update",
      subjectType: "organization",
      subjectId: org.id,
      before: { onboarded: false },
      after: { onboarded: true },
    });
  });
}
