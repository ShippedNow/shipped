"use server";

import { GitHubApiError, syncInstallations } from "@shipped/github";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { appCredentials, findGithubApp, forgetGithubApp } from "@/lib/github-app";
import type { FormState } from "@/lib/planning";
import { requireAdmin } from "@/lib/session";

export async function syncGithubAction(_prev: FormState, _form: FormData): Promise<FormState> {
  await requireAdmin();
  const app = await findGithubApp();
  if (!app) return { error: "No GitHub App is set up." };
  try {
    const r = await syncInstallations(getDb(), app.organizationId, appCredentials(app));
    revalidatePath("/admin/github");
    return {
      ok: `GitHub reports ${r.installations} ${r.installations === 1 ? "installation" : "installations"} with ${r.repos} ${r.repos === 1 ? "repository" : "repositories"}.`,
    };
  } catch (err) {
    if (err instanceof GitHubApiError) return { error: `GitHub refused: ${err.message}` };
    throw err;
  }
}

export async function forgetGithubAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  if (form.get("confirm") !== "on") return { error: "Tick the box to confirm." };
  const app = await findGithubApp();
  if (!app) return { error: "No GitHub App is set up." };
  await forgetGithubApp(app.id);
  revalidatePath("/admin/github");
  return { ok: "Disconnected." };
}
