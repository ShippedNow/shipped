"use server";

import { createInvitation, INVITE_DAYS, revokeInvitation } from "@shipped/auth";
import { PlanningError, removeMember, setMemberRole } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { appUrl } from "@/lib/auth";
import { type OrgPage, orgFromForm } from "@/lib/org";

// Team management is per organization: roles live on the membership, and removing someone takes
// away this organization only. Instance-wide account actions (Better Auth's admin API) are not
// used here; the one that remains, setting a password, is on the platform Instance page.

export type FormState = { ok?: string; error?: string; link?: string; field?: string };

async function adminFromForm(form: FormData): Promise<OrgPage> {
  const page = await orgFromForm(form);
  if (!page.isAdmin) throw new PlanningError("forbidden", "Only an admin can change this.");
  return page;
}

async function run(fn: () => Promise<unknown>, ok: string): Promise<FormState> {
  try {
    await fn();
    return { ok };
  } catch (err) {
    if (err instanceof PlanningError) return { error: err.message };
    throw err;
  }
}

export async function inviteAction(_prev: FormState, form: FormData): Promise<FormState> {
  let page: OrgPage;
  try {
    page = await adminFromForm(form);
  } catch (err) {
    if (err instanceof PlanningError) return { error: err.message };
    throw err;
  }
  const result = await createInvitation(page.ctx, {
    email: String(form.get("email") ?? ""),
    name: String(form.get("name") ?? ""),
    role: form.get("role") === "admin" ? "admin" : "member",
    invitedById: page.session.user.id,
  });
  if (!result.ok) return { error: result.message, field: result.field };
  revalidatePath(page.href("/admin/users"));
  revalidatePath(page.href("/welcome"));
  return {
    ok: `Send this link to ${result.invitation.email}. It works once and expires in ${INVITE_DAYS} days. It won't be shown again.`,
    link: appUrl(`/invite/${result.token}`),
  };
}

export async function revokeInviteAction(_prev: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const page = await adminFromForm(form);
    await revokeInvitation(page.ctx, String(form.get("id") ?? ""));
    revalidatePath(page.href("/admin/users"));
    revalidatePath(page.href("/welcome"));
  }, "Revoked.");
}

export async function setRoleAction(_prev: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const page = await orgFromForm(form);
    await setMemberRole(page.ctx, {
      userId: String(form.get("userId") ?? ""),
      role: form.get("role") === "admin" ? "admin" : "member",
    });
    revalidatePath(page.href("/admin/users"));
  }, "Role changed.");
}

export async function removeMemberAction(_prev: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const page = await orgFromForm(form);
    await removeMember(page.ctx, { userId: String(form.get("userId") ?? "") });
    revalidatePath(page.href("/admin/users"));
  }, "Removed from the organization.");
}
