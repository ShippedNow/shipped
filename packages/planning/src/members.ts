import { schema, sql } from "@shipped/db";
import { and, asc, eq } from "@shipped/db/orm";
import { z } from "zod";
import { audit, type OrgScope, type Tx, withOrg } from "./base";
import { assertAdmin, invalid, notFound, type PlanningContext, PlanningError } from "./context";
import { parse } from "./fields";

// Membership is per organization: removing someone here takes away this organization only. Their
// login, and any other organizations they belong to, are untouched.

export type MemberRow = {
  userId: string;
  name: string;
  email: string;
  role: "admin" | "member";
  joinedAt: Date;
};

const roleInput = z.object({
  userId: z.uuid({ error: "Choose a person." }),
  role: z.enum(["admin", "member"], { error: "Choose a role." }),
});
const removeInput = z.object({ userId: z.uuid({ error: "Choose a person." }) });

export async function listMembers(scope: OrgScope): Promise<MemberRow[]> {
  return withOrg(scope, (tx) =>
    tx
      .select({
        userId: schema.member.userId,
        name: schema.user.name,
        email: schema.user.email,
        role: schema.member.role,
        joinedAt: schema.member.createdAt,
      })
      .from(schema.member)
      .innerJoin(schema.user, eq(schema.user.id, schema.member.userId))
      .where(eq(schema.member.organizationId, scope.organizationId))
      .orderBy(asc(schema.member.createdAt)),
  );
}

/** Locks the organization's admin rows, so two demotions at once cannot leave none. */
async function lockedAdminCount(tx: Tx, orgId: string) {
  const rows = await tx
    .select({ userId: schema.member.userId })
    .from(schema.member)
    .where(and(eq(schema.member.organizationId, orgId), eq(schema.member.role, "admin")))
    .for("update");
  return rows.length;
}

export async function setMemberRole(ctx: PlanningContext, input: unknown): Promise<void> {
  assertAdmin(ctx);
  const data = parse(roleInput, input);
  if (data.userId === ctx.actor.userId)
    throw new PlanningError("forbidden", "You can't change your own role. Ask another admin.");
  await withOrg(ctx, async (tx) => {
    const [current] = await tx
      .select()
      .from(schema.member)
      .where(
        and(
          eq(schema.member.organizationId, ctx.organizationId),
          eq(schema.member.userId, data.userId),
        ),
      )
      .for("update");
    if (!current) throw notFound("member");
    if (current.role === data.role) return;
    if (current.role === "admin" && (await lockedAdminCount(tx, ctx.organizationId)) <= 1)
      throw invalid("role", "The organization needs at least one admin.");
    await tx.update(schema.member).set({ role: data.role }).where(eq(schema.member.id, current.id));
    await audit(tx, ctx, {
      organizationId: ctx.organizationId,
      action: "update",
      subjectType: "member",
      subjectId: data.userId,
      before: { role: current.role },
      after: { role: data.role },
    });
  });
}

export async function removeMember(ctx: PlanningContext, input: unknown): Promise<void> {
  assertAdmin(ctx);
  const data = parse(removeInput, input);
  if (data.userId === ctx.actor.userId)
    throw new PlanningError("forbidden", "You can't remove yourself. Ask another admin.");
  await withOrg(ctx, async (tx) => {
    const [current] = await tx
      .select()
      .from(schema.member)
      .where(
        and(
          eq(schema.member.organizationId, ctx.organizationId),
          eq(schema.member.userId, data.userId),
        ),
      )
      .for("update");
    if (!current) throw notFound("member");
    if (current.role === "admin" && (await lockedAdminCount(tx, ctx.organizationId)) <= 1)
      throw invalid("userId", "The organization needs at least one admin.");
    await tx.delete(schema.member).where(eq(schema.member.id, current.id));
    // Their sessions stay valid for other organizations; this one is closed to them at once,
    // because every page checks membership.
    await audit(tx, ctx, {
      organizationId: ctx.organizationId,
      action: "unlink",
      subjectType: "member",
      subjectId: data.userId,
      before: { role: current.role },
    });
  });
}

/** Counts members, for first-run progress. */
export async function memberCount(scope: OrgScope): Promise<number> {
  const [row] = await withOrg(scope, (tx) =>
    tx
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.member)
      .where(eq(schema.member.organizationId, scope.organizationId)),
  );
  return row?.n ?? 0;
}
