"use server";

import { passwordProblem } from "@shipped/auth";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { requireAdmin } from "@/lib/session";

export type FormState = { ok?: string; error?: string };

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
