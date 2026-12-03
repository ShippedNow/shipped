"use server";

import { GitHubApiError, syncInstallations } from "@shipped/github";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { appCredentials, findGithubApp, forgetGithubApp } from "@/lib/github-app";
import { orgFromForm } from "@/lib/org";
import type { FormState } from "@/lib/planning";

export async function syncGithubAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { org, isAdmin, href } = await orgFromForm(form);
  if (!isAdmin) return { error: "Only an admin can change this." };
  const app = await findGithubApp(org.id);
  if (!app) return { error: "No GitHub App is set up." };
  try {
    const r = await syncInstallations(getDb(), app.organizationId, appCredentials(app));
    revalidatePath(href("/admin/github"));
    return {
      ok: `GitHub reports ${r.installations} ${r.installations === 1 ? "installation" : "installations"} with ${r.repos} ${r.repos === 1 ? "repository" : "repositories"}.`,
    };
  } catch (err) {
    if (err instanceof GitHubApiError) return { error: `GitHub refused: ${err.message}` };
    throw err;
  }
}

export async function forgetGithubAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { org, isAdmin, href } = await orgFromForm(form);
  if (!isAdmin) return { error: "Only an admin can change this." };
  if (form.get("confirm") !== "on") return { error: "Tick the box to confirm." };
  const app = await findGithubApp(org.id);
  if (!app) return { error: "No GitHub App is set up." };
  await forgetGithubApp(org.id, app.id);
  revalidatePath(href("/admin/github"));
  return { ok: "Disconnected." };
}
