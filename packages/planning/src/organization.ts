import { asSystem, type Executor, schema, sql } from "@shipped/db";
import { and, asc, eq } from "@shipped/db/orm";
import { z } from "zod";
import { audit, type Organization, requireOrganization, withOrg } from "./base";
import { type ActorContext, assertAdmin, conflict, invalid, type PlanningContext } from "./context";
import { diff, parse, requiredText, versionField } from "./fields";
import { KEY_PREFIX_PATTERN, LABEL_MAX, NAME_MAX, RESERVED_SLUGS, SLUG_PATTERN } from "./rules";

const prefixField = z
  .string({ error: "Enter a key prefix." })
  .trim()
  .toUpperCase()
  .regex(KEY_PREFIX_PATTERN, {
    error: "Use 2 to 6 letters or digits, starting with a letter, like SHP.",
  });

const slugField = z.preprocess(
  (v) => (typeof v === "string" ? v.trim().toLowerCase() : v),
  z
    .string()
    .regex(SLUG_PATTERN, {
      error: "Use 2 to 40 lower-case letters, digits or dashes, like acme or acme-labs.",
    })
    .refine((v) => !RESERVED_SLUGS.has(v), { error: "That address is reserved. Pick another." })
    .optional()
    .or(z.literal("").transform(() => undefined)),
);

const createInput = z.object({
  name: requiredText("name", NAME_MAX),
  slug: slugField,
  // Made from the name when left out; an admin can change it until the first key is issued.
  featureKeyPrefix: prefixField.optional(),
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
  /**
   * Hosted: whether people who sign up with the organization's email domain join it on their
   * own, as members. On unless an admin turns it off; then they need an invitation.
   */
  domainJoin?: boolean;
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

/** Whether people with the organization's domain may join without an invitation. */
export function domainJoinOpen(org: Organization): boolean {
  return Boolean(org.domain) && settingsOf(org).domainJoin !== false;
}

export type { Organization };

function uniqueViolation(err: unknown, constraint: string): boolean {
  const e = (err as { cause?: unknown })?.cause ?? err;
  const pg = e as { code?: string; constraint?: string };
  return pg?.code === "23505" && pg.constraint === constraint;
}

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

/**
 * A key prefix made from an organization name: the first three letters or digits from its first
 * letter on, so "Palouse" gives PAL and "1st Plate" gives STP. Falls back to ORG.
 */
export function prefixFromName(name: string): string {
  const chars = name
    .normalize("NFKD")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  const start = chars.search(/[A-Z]/);
  const prefix = start < 0 ? "" : chars.slice(start, start + 3);
  return prefix.length >= 2 ? prefix : "ORG";
}

/** Whether any feature or initiative key has been issued, which fixes the prefix. */
export function keysIssued(org: Organization): boolean {
  return org.nextFeatureNumber > 1 || org.nextInitiativeNumber > 1;
}

export type Membership = {
  organizationId: string;
  slug: string;
  name: string;
  role: "admin" | "member";
};

/** Every organization a person belongs to, for the switcher. Crosses organizations on purpose. */
export async function listMemberships(db: Executor, userId: string): Promise<Membership[]> {
  return asSystem(db, (tx) =>
    tx
      .select({
        organizationId: schema.organization.id,
        slug: schema.organization.slug,
        name: schema.organization.name,
        role: schema.member.role,
      })
      .from(schema.member)
      .innerJoin(schema.organization, eq(schema.organization.id, schema.member.organizationId))
      .where(eq(schema.member.userId, userId))
      .orderBy(asc(schema.organization.name)),
  );
}

/**
 * The organization at a URL slug and the person's membership in it, or null when either is
 * missing. One answer for both, so a URL does not reveal which organizations exist.
 */
export async function findMembershipBySlug(
  db: Executor,
  slug: string,
  userId: string,
): Promise<{ organization: Organization; role: "admin" | "member" } | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const [row] = await asSystem(db, (tx) =>
    tx
      .select({ organization: schema.organization, role: schema.member.role })
      .from(schema.organization)
      .innerJoin(
        schema.member,
        and(
          eq(schema.member.organizationId, schema.organization.id),
          eq(schema.member.userId, userId),
        ),
      )
      .where(eq(schema.organization.slug, slug)),
  );
  return row ?? null;
}

/** Whether any organization exists yet, for the self-hosted first run. */
export async function anyOrganization(db: Executor): Promise<boolean> {
  const rows = await asSystem(db, (tx) =>
    tx.select({ id: schema.organization.id }).from(schema.organization).limit(1),
  );
  return rows.length > 0;
}

async function freeSlug(tx: Executor, base: string): Promise<string> {
  for (let n = 1; n < 100; n++) {
    const candidate = n === 1 ? base : `${base.slice(0, 37)}-${n}`;
    if (RESERVED_SLUGS.has(candidate)) continue;
    const [taken] = await tx
      .select({ id: schema.organization.id })
      .from(schema.organization)
      .where(eq(schema.organization.slug, candidate));
    if (!taken) return candidate;
  }
  throw invalid("slug", "Pick an address for the organization.");
}

/**
 * Creates an organization and makes the actor its first admin. Who may create one, and which
 * email domain it claims (hosted only), is decided by the caller.
 */
export async function createOrganization(
  ctx: ActorContext,
  input: unknown,
  opts: { domain?: string | null } = {},
): Promise<Organization> {
  const data = parse(createInput, input);
  const domain = opts.domain?.toLowerCase() || null;
  return asSystem(ctx.db, async (tx) => {
    if (domain) {
      const [claimed] = await tx
        .select({ id: schema.organization.id })
        .from(schema.organization)
        .where(eq(schema.organization.domain, domain));
      if (claimed)
        throw invalid("name", `Someone from ${domain} has already set up your organization.`);
    }
    let slug: string;
    if (data.slug) {
      const [taken] = await tx
        .select({ id: schema.organization.id })
        .from(schema.organization)
        .where(eq(schema.organization.slug, data.slug));
      if (taken) throw invalid("slug", "Another organization already uses that address.");
      slug = data.slug;
    } else {
      slug = await freeSlug(tx, slugify(data.name));
    }
    const [org] = await tx
      .insert(schema.organization)
      .values({
        name: data.name,
        slug,
        domain,
        featureKeyPrefix: data.featureKeyPrefix ?? prefixFromName(data.name),
      })
      .returning()
      .catch((err: unknown) => {
        // Two people from one domain at the same moment: the unique index settles it.
        if (uniqueViolation(err, "organization_domain_uq"))
          throw invalid("name", `Someone from ${domain} has already set up your organization.`);
        if (uniqueViolation(err, "organization_slug_key"))
          throw invalid("slug", "Another organization already uses that address.");
        throw err;
      });
    if (!org) throw new Error("organization insert returned nothing");
    await tx
      .insert(schema.member)
      .values({ organizationId: org.id, userId: ctx.actor.userId, role: "admin" });
    await audit(tx, ctx, {
      organizationId: org.id,
      action: "create",
      subjectType: "organization",
      subjectId: org.id,
      after: {
        name: org.name,
        slug: org.slug,
        domain: org.domain,
        featureKeyPrefix: org.featureKeyPrefix,
      },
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
  return withOrg(ctx, async (tx) => {
    const current = await requireOrganization(tx, ctx.organizationId);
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
  await withOrg(ctx, async (tx) => {
    const org = await requireOrganization(tx, ctx.organizationId);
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

/** Turns joining by email domain on or off. Admins only; hosted organizations with a domain. */
export async function setDomainJoin(ctx: PlanningContext, input: { open: boolean }): Promise<void> {
  assertAdmin(ctx);
  await withOrg(ctx, async (tx) => {
    const org = await requireOrganization(tx, ctx.organizationId);
    if (!org.domain) throw invalid("open", "This organization has no email domain.");
    const before = domainJoinOpen(org);
    if (before === input.open) return;
    await tx
      .update(schema.organization)
      .set({
        settings: sql`${schema.organization.settings} || ${JSON.stringify({ domainJoin: input.open })}::jsonb`,
      })
      .where(eq(schema.organization.id, org.id));
    await audit(tx, ctx, {
      organizationId: org.id,
      action: "update",
      subjectType: "organization",
      subjectId: org.id,
      before: { domainJoin: before },
      after: { domainJoin: input.open },
    });
  });
}
