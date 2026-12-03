"use server";

import { passwordProblem } from "@shipped/auth";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { requireAdmin } from "@/lib/session";

export type FormState = { ok?: string; error?: string };

/**
 * Platform admins only: a login can belong to several organizations, so no organization's admin
 * may change its password. Better Auth checks the caller's platform role again from the headers.
 */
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
    return { error: err instanceof Error && err.message ? err.message : "Could not set it." };
  }
  return { ok: "Password set. Their existing sessions were signed out." };
}
