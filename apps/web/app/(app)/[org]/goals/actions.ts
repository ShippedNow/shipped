"use server";

import { createGoal, type Goal, updateGoal } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { orgFromForm } from "@/lib/org";
import { type FormState, formValues, runForm } from "@/lib/planning";

export async function createGoalAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  let created: Goal | undefined;
  const state = await runForm(values, async () => {
    created = await createGoal(ctx, values);
  });
  if (state.error || !created) return state;
  revalidatePath(href("/goals"), "layout");
  redirect(href(`/goals/${created.id}`));
}

export async function updateGoalAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  const state = await runForm(values, () => updateGoal(ctx, values), "Saved.");
  revalidatePath(href("/goals"), "layout");
  return state;
}
