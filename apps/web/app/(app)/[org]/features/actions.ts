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
import { orgFromForm } from "@/lib/org";
import { type FormState, formValues, runForm } from "@/lib/planning";

export async function createFeatureAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  let created: Feature | undefined;
  const state = await runForm(values, async () => {
    created = await createFeature(ctx, values);
  });
  if (state.error || !created) return state;
  revalidatePath(href("/features"));
  redirect(href(`/features/${created.key}`));
}

export async function updateFeatureAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  const state = await runForm(values, () => updateFeature(ctx, values), "Saved.");
  revalidatePath(href("/features"), "layout");
  return state;
}

export async function addDependencyAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  const state = await runForm(values, () => addDependency(ctx, values), "Added.");
  revalidatePath(href("/features"), "layout");
  return state;
}

export async function removeDependencyAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  const state = await runForm(values, () => removeDependency(ctx, values));
  revalidatePath(href("/features"), "layout");
  return state;
}
