"use server";

import {
  addDependency,
  createFeature,
  type Feature,
  removeDependency,
  updateFeature,
} from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, formValues, planningContext, runForm } from "@/lib/planning";

export async function createFeatureAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  let created: Feature | undefined;
  const state = await runForm(values, async () => {
    created = await createFeature(ctx, values);
  });
  if (state.error || !created) return state;
  revalidatePath("/features");
  redirect(`/features/${created.key}`);
}

export async function updateFeatureAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => updateFeature(ctx, values), "Saved.");
  revalidatePath("/features", "layout");
  return state;
}

export async function addDependencyAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => addDependency(ctx, values), "Added.");
  revalidatePath("/features", "layout");
  return state;
}

export async function removeDependencyAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => removeDependency(ctx, values));
  revalidatePath("/features", "layout");
  return state;
}
