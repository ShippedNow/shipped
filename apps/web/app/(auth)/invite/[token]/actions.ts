"use server";

import { acceptInvitation } from "@shipped/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";

export type AcceptState = { error?: string; field?: string; gone?: boolean; name?: string };

export async function acceptInvitationAction(
  _prev: AcceptState,
  form: FormData,
): Promise<AcceptState> {
  const token = String(form.get("token") ?? "");
  const name = String(form.get("name") ?? "");
  const password = String(form.get("password") ?? "");
  const result = await acceptInvitation(getAuth(), getDb(), { token, name, password });
  if (!result.ok)
    return { error: result.message, field: result.field, gone: result.reason === "gone", name };
  try {
    await getAuth().api.signInEmail({
      body: { email: result.email, password },
      headers: await headers(),
    });
  } catch {
    redirect("/sign-in?joined=1");
  }
  redirect("/");
}
