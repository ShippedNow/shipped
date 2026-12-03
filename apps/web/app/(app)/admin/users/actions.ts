"use server";

import { createInvitation, INVITE_DAYS, passwordProblem, revokeInvitation } from "@shipped/auth";
import { schema, sql } from "@shipped/db";
import { and, eq } from "@shipped/db/orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { appUrl, getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export type FormState = { ok?: string; error?: string; link?: string; field?: string };

function messageOf(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export async function createUserAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const role = form.get("role") === "admin" ? "admin" : "user";
  if (!name || !email) return { error: "Enter a name and email." };
  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  try {
    // Passing the request headers makes Better Auth check that the caller is an admin.
    await getAuth().api.createUser({
      headers: await headers(),
      body: { name, email, password, role },
    });
  } catch (err) {
    return { error: messageOf(err, "Could not create the user.") };
  }
  revalidatePath("/admin/users");
  return { ok: `Created ${email}. Give them the password through a private channel.` };
}

export async function setPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const userId = String(form.get("userId") ?? "");
  const newPassword = String(form.get("password") ?? "");
  const problem = passwordProblem(newPassword);
  if (problem) return { error: problem };
  try {
    const h = await headers();
    await getAuth().api.setUserPassword({ headers: h, body: { userId, newPassword } });
    // A new password signs the person out everywhere.
    await getAuth().api.revokeUserSessions({ headers: h, body: { userId } });
  } catch (err) {
    return { error: messageOf(err, "Could not set the password.") };
  }
  return { ok: "Password set. Their existing sessions were signed out." };
}

export async function inviteAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  const result = await createInvitation(getDb(), {
    email: String(form.get("email") ?? ""),
    name: String(form.get("name") ?? ""),
    role: form.get("role") === "admin" ? "admin" : "user",
    invitedById: user.id,
  });
  if (!result.ok) return { error: result.message, field: result.field };
  revalidatePath("/admin/users");
  revalidatePath("/welcome");
  return {
    ok: `Send this link to ${result.invitation.email}. It works once and expires in ${INVITE_DAYS} days. It won't be shown again.`,
    link: appUrl(`/invite/${result.token}`),
  };
}

export async function revokeInviteAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  await revokeInvitation(getDb(), String(form.get("id") ?? ""));
  revalidatePath("/admin/users");
  revalidatePath("/welcome");
  return { ok: "Revoked." };
}

async function adminCount(): Promise<number> {
  const rows = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.user)
    .where(and(eq(schema.user.role, "admin"), sql`coalesce(${schema.user.banned}, false) = false`));
  return rows[0]?.n ?? 0;
}

export async function setRoleAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user: me } = await requireAdmin();
  const userId = String(form.get("userId") ?? "");
  const role = form.get("role") === "admin" ? "admin" : "user";
  if (userId === me.id) return { error: "You can't change your own role. Ask another admin." };
  if (role === "user") {
    const [target] = await getDb()
      .select({ role: schema.user.role })
      .from(schema.user)
      .where(eq(schema.user.id, userId));
    if (target?.role === "admin" && (await adminCount()) <= 1)
      return { error: "Shipped needs at least one admin." };
  }
  try {
    await getAuth().api.setRole({ headers: await headers(), body: { userId, role } });
  } catch (err) {
    return { error: messageOf(err, "Could not change the role.") };
  }
  revalidatePath("/admin/users");
  return { ok: "Role changed." };
}

/** Removing access bans the account and signs it out; its history and ownership stay. */
export async function setAccessAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user: me } = await requireAdmin();
  const userId = String(form.get("userId") ?? "");
  const remove = form.get("access") === "remove";
  if (userId === me.id) return { error: "You can't remove your own access." };
  try {
    const h = await headers();
    if (remove) {
      await getAuth().api.banUser({
        headers: h,
        body: { userId, banReason: "Access removed by an admin" },
      });
      await getAuth().api.revokeUserSessions({ headers: h, body: { userId } });
    } else {
      await getAuth().api.unbanUser({ headers: h, body: { userId } });
    }
  } catch (err) {
    return { error: messageOf(err, "Could not change their access.") };
  }
  revalidatePath("/admin/users");
  return { ok: remove ? "Access removed." : "Access restored." };
}
