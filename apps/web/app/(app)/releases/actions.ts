"use server";

import { createRelease, updateRelease } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { type FormState, formValues, planningContext, runForm } from "@/lib/planning";

export async function createReleaseAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => createRelease(ctx, values), `Added ${values.name}.`);
  revalidatePath("/releases", "layout");
  return state;
}

export async function updateReleaseAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => updateRelease(ctx, values), "Saved.");
  revalidatePath("/releases", "layout");
  return state;
}
