"use server";

import { createInvitation, INVITE_DAYS, revokeInvitation } from "@shipped/auth";
import { invitationMessage } from "@shipped/email";
import { PlanningError, removeMember, setMemberRole } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { appUrl } from "@/lib/auth";
import { getMailer } from "@/lib/email";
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
  const link = appUrl(`/invite/${result.token}`);
  const email = result.invitation.email;
  const expiry = `It works once and expires in ${INVITE_DAYS} days.`;

  // Email it when this deployment can. The link is shown either way, so a bounced or slow email
  // never leaves the admin stuck.
  const mailer = getMailer();
  if (mailer && form.get("send") !== "off") {
    try {
      await mailer.send(
        invitationMessage(email, {
          organization: page.org.name,
          inviter: page.session.user.name,
          url: link,
          days: INVITE_DAYS,
        }),
      );
      return {
        ok: `Emailed an invitation to ${email}. ${expiry} You can also copy the link.`,
        link,
      };
    } catch (err) {
      console.error("invitation email failed", err);
      return {
        ok: `The invitation email to ${email} didn't send, so send this link yourself. ${expiry}`,
        link,
      };
    }
  }
  return { ok: `Send this link to ${email}. ${expiry} It won't be shown again.`, link };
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
