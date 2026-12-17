"use server";

import { createFirstAdmin, newPasswordProblem } from "@shipped/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { mode } from "@/lib/mode";
import { platformHref } from "@/lib/platform";
import { setupCodeMatches } from "@/lib/setup-code";

export type SetupState = { error?: string; values?: { name: string; email: string } };

export async function setupAction(_prev: SetupState, form: FormData): Promise<SetupState> {
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const values = { name, email };

  if (!setupCodeMatches(String(form.get("code") ?? ""))) {
    return { error: "That setup code is not right.", values };
  }
  if (!name || !email) return { error: "Enter your name and email.", values };
  const problem = newPasswordProblem(password, form.get("confirmPassword"));
  if (problem) return { error: problem, values };

  const hosted = mode() === "hosted";
  const result = await createFirstAdmin(
    getAuth(),
    getDb(),
    { name, email, password },
    { until: hosted ? "any-admin" : "any-user" },
  );
  if (!result.ok) {
    if (result.reason === "already_set_up") redirect("/sign-in");
    return { error: result.message, values };
  }
  // Sign the new admin straight in and take them to the first-run steps. If that fails for any
  // reason, the account exists and the sign-in page still works.
  try {
    await getAuth().api.signInEmail({ body: { email, password }, headers: await headers() });
  } catch {
    redirect("/sign-in?created=1");
  }
  redirect(hosted ? platformHref("/") : "/");
}
