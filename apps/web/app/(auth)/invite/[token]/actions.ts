"use server";

import { acceptInvitation, joinWithInvitation, newPasswordProblem } from "@shipped/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { orgHref } from "@/lib/org";
import { requireSession } from "@/lib/session";

export type AcceptState = {
  error?: string;
  field?: string;
  gone?: boolean;
  signIn?: boolean;
  name?: string;
};

/** Someone new: creates their login with the password they chose, joins, and signs them in. */
export async function acceptInvitationAction(
  _prev: AcceptState,
  form: FormData,
): Promise<AcceptState> {
  const token = String(form.get("token") ?? "");
  const name = String(form.get("name") ?? "");
  const password = String(form.get("password") ?? "");
  const problem = newPasswordProblem(password, form.get("confirmPassword"));
  if (problem) return { error: problem, field: "password", name };
  const result = await acceptInvitation(getAuth(), getDb(), { token, name, password });
  if (!result.ok)
    return {
      error: result.message,
      field: result.field,
      gone: result.reason === "gone",
      signIn: result.reason === "sign_in",
      name,
    };
  try {
    await getAuth().api.signInEmail({
      body: { email: result.email, password },
      headers: await headers(),
    });
  } catch {
    redirect(`/sign-in?joined=1&next=${encodeURIComponent(orgHref(result.organizationSlug))}`);
  }
  redirect(orgHref(result.organizationSlug));
}

export type JoinState = { error?: string; wrongAccount?: boolean; gone?: boolean };

/** Someone signed in: joins with their existing login, if the invitation is for their address. */
export async function joinInvitationAction(_prev: JoinState, form: FormData): Promise<JoinState> {
  const { user } = await requireSession();
  const result = await joinWithInvitation(getDb(), {
    token: String(form.get("token") ?? ""),
    userId: user.id,
    email: user.email,
  });
  if (!result.ok)
    return {
      error: result.message,
      wrongAccount: result.reason === "wrong_account",
      gone: result.reason === "gone",
    };
  redirect(orgHref(result.organizationSlug));
}
