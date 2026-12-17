"use server";

import {
  newPasswordProblem,
  removeDomainRule,
  setDomainRule,
  startImpersonation,
} from "@shipped/auth";
import { schema } from "@shipped/db";
import { eq, sql } from "@shipped/db/orm";
import {
  deleteOrganization,
  PlanningError,
  reactivateOrganization,
  recordPlatformAudit,
  suspendOrganization,
} from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { appUrl, getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { FormState } from "@/lib/planning";
import { platformHref, requirePlatformAdmin } from "@/lib/platform";

// Every action here re-checks that the caller is a platform admin; Better Auth's admin
// endpoints check the role again from the session headers.

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

async function run(fn: () => Promise<unknown>, ok: string): Promise<FormState> {
  try {
    await fn();
    return { ok };
  } catch (err) {
    if (err instanceof PlanningError) return { error: err.message, fieldErrors: err.fieldErrors };
    // Better Auth's APIError carries a message fit to show.
    if (err && typeof err === "object" && "body" in err) {
      const body = (err as { body?: { message?: string } }).body;
      if (body?.message) return { error: body.message };
    }
    throw err;
  }
}

function refresh() {
  revalidatePath("/platform", "layout");
}

async function targetUser(id: string) {
  const [user] = await getDb()
    .select({ id: schema.user.id, email: schema.user.email, role: schema.user.role })
    .from(schema.user)
    .where(eq(schema.user.id, id));
  if (!user) throw new PlanningError("not_found", "No such user.");
  return user;
}

// Organizations

export async function suspendOrganizationAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { actor } = await requirePlatformAdmin();
  return run(async () => {
    await suspendOrganization(getDb(), actor, {
      id: field(form, "id"),
      reason: field(form, "reason"),
    });
    refresh();
  }, "Suspended. Its members now see a notice instead of the organization.");
}

export async function reactivateOrganizationAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { actor } = await requirePlatformAdmin();
  return run(async () => {
    await reactivateOrganization(getDb(), actor, { id: field(form, "id") });
    refresh();
  }, "Reactivated.");
}

export async function deleteOrganizationAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { actor } = await requirePlatformAdmin();
  const state = await run(
    () =>
      deleteOrganization(getDb(), actor, {
        id: field(form, "id"),
        confirmName: field(form, "confirmName"),
      }),
    "Deleted.",
  );
  if (state.error) return state;
  refresh();
  redirect(platformHref("/orgs?deleted=1"));
}

// Users

export async function impersonateAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { actor } = await requirePlatformAdmin();
  const userId = field(form, "userId");
  const user = await targetUser(userId).catch(() => null);
  if (!user) return { error: "No such user." };
  const result = await startImpersonation(getDb(), { adminId: actor.id, targetUserId: userId });
  if (!result.ok) return { error: result.message };
  await recordPlatformAudit(getDb(), actor, {
    action: "impersonate",
    subjectType: "user",
    subjectId: user.id,
    subjectLabel: user.email,
  });
  // The app trades the code for a session on its own hostname. See impersonation.ts.
  redirect(`${appUrl("/api/impersonate")}?code=${encodeURIComponent(result.code)}`);
}

export async function banUserAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { actor } = await requirePlatformAdmin();
  return run(async () => {
    const user = await targetUser(field(form, "userId"));
    if (user.id === actor.id) throw new PlanningError("forbidden", "You can't ban yourself.");
    if (user.role === "admin")
      throw new PlanningError("forbidden", "Remove their master admin access first.");
    const reason = field(form, "reason").slice(0, 500) || undefined;
    const h = await headers();
    await getAuth().api.banUser({ headers: h, body: { userId: user.id, banReason: reason } });
    // Banning ends their sessions too; this makes sure of it.
    await getAuth().api.revokeUserSessions({ headers: h, body: { userId: user.id } });
    await recordPlatformAudit(getDb(), actor, {
      action: "ban",
      subjectType: "user",
      subjectId: user.id,
      subjectLabel: user.email,
      detail: reason ? { reason } : null,
    });
    refresh();
  }, "Banned and signed out everywhere.");
}

export async function unbanUserAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { actor } = await requirePlatformAdmin();
  return run(async () => {
    const user = await targetUser(field(form, "userId"));
    await getAuth().api.unbanUser({ headers: await headers(), body: { userId: user.id } });
    await recordPlatformAudit(getDb(), actor, {
      action: "unban",
      subjectType: "user",
      subjectId: user.id,
      subjectLabel: user.email,
    });
    refresh();
  }, "Unbanned. They can sign in again.");
}

export async function revokeSessionsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { actor } = await requirePlatformAdmin();
  return run(async () => {
    const user = await targetUser(field(form, "userId"));
    if (user.id === actor.id)
      throw new PlanningError("forbidden", "That would sign you out too. Use Sign out instead.");
    await getAuth().api.revokeUserSessions({ headers: await headers(), body: { userId: user.id } });
    await recordPlatformAudit(getDb(), actor, {
      action: "revoke_sessions",
      subjectType: "user",
      subjectId: user.id,
      subjectLabel: user.email,
    });
    refresh();
  }, "Signed out everywhere.");
}

export async function setPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requirePlatformAdmin();
  const userId = field(form, "userId");
  const newPassword = String(form.get("password") ?? "");
  const problem = newPasswordProblem(newPassword, form.get("confirmPassword"));
  if (problem) return { error: problem };
  return run(async () => {
    const h = await headers();
    await getAuth().api.setUserPassword({ headers: h, body: { userId, newPassword } });
    // A new password signs the person out everywhere.
    await getAuth().api.revokeUserSessions({ headers: h, body: { userId } });
  }, "Password set. Their existing sessions were signed out.");
}

// Master admins

export async function grantAdminAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { actor } = await requirePlatformAdmin();
  const email = field(form, "email").toLowerCase();
  return run(async () => {
    const [user] = await getDb()
      .select({ id: schema.user.id, email: schema.user.email, role: schema.user.role })
      .from(schema.user)
      .where(sql`lower(${schema.user.email}) = ${email}`);
    if (!user)
      throw new PlanningError(
        "invalid",
        `No one has a login with ${email || "that address"}. They need to sign up or be invited first.`,
      );
    if (user.role === "admin") return;
    await getAuth().api.setRole({
      headers: await headers(),
      body: { userId: user.id, role: "admin" },
    });
    await recordPlatformAudit(getDb(), actor, {
      action: "grant_admin",
      subjectType: "user",
      subjectId: user.id,
      subjectLabel: user.email,
    });
    refresh();
  }, `${email} is now a master admin.`);
}

export async function revokeAdminAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { actor } = await requirePlatformAdmin();
  return run(async () => {
    const user = await targetUser(field(form, "userId"));
    if (user.id === actor.id)
      throw new PlanningError("forbidden", "You can't remove yourself. Ask another master admin.");
    await getAuth().api.setRole({
      headers: await headers(),
      body: { userId: user.id, role: "user" },
    });
    await recordPlatformAudit(getDb(), actor, {
      action: "revoke_admin",
      subjectType: "user",
      subjectId: user.id,
      subjectLabel: user.email,
    });
    refresh();
  }, "Master admin access removed.");
}

// Email domains

export async function setDomainRuleAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { actor } = await requirePlatformAdmin();
  const kind = form.get("kind") === "allow" ? "allow" : "block";
  const result = await setDomainRule(getDb(), {
    domain: field(form, "domain"),
    kind,
    note: field(form, "note"),
    createdById: actor.id,
  });
  if (!result.ok) return { error: result.message, fieldErrors: { domain: result.message } };
  await recordPlatformAudit(getDb(), actor, {
    action: "domain_rule",
    subjectType: "email_domain",
    subjectId: result.rule.domain,
    subjectLabel: result.rule.domain,
    detail: { kind, note: result.rule.note },
  });
  refresh();
  return {
    ok:
      kind === "block"
        ? `${result.rule.domain} can no longer be used to sign up.`
        : `${result.rule.domain} counts as a work domain now.`,
  };
}

export async function removeDomainRuleAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { actor } = await requirePlatformAdmin();
  const removed = await removeDomainRule(getDb(), field(form, "domain"));
  if (removed) {
    await recordPlatformAudit(getDb(), actor, {
      action: "domain_rule",
      subjectType: "email_domain",
      subjectId: removed.domain,
      subjectLabel: removed.domain,
      detail: { kind: "removed", was: removed.kind },
    });
    refresh();
  }
  return { ok: "Removed." };
}
