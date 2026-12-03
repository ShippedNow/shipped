"use server";

import { createRelease, type Release, updateRelease } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, formValues, planningContext, runForm } from "@/lib/planning";

export async function createReleaseAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  let created: Release | undefined;
  const state = await runForm(values, async () => {
    created = await createRelease(ctx, values);
  });
  if (state.error || !created) return state;
  revalidatePath("/releases", "layout");
  redirect(`/releases/${created.id}`);
}

export async function updateReleaseAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => updateRelease(ctx, values), "Saved.");
  revalidatePath("/releases", "layout");
  return state;
}
