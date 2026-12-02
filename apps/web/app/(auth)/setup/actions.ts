"use server";

import { createFirstAdmin, passwordProblem } from "@shipped/auth";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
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
  const problem = passwordProblem(password);
  if (problem) return { error: problem, values };

  const result = await createFirstAdmin(getAuth(), getDb(), { name, email, password });
  if (!result.ok) {
    if (result.reason === "already_set_up") redirect("/sign-in");
    return { error: result.message, values };
  }
  redirect("/sign-in?created=1");
}
