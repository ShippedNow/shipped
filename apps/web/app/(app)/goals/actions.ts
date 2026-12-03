"use server";

import { createGoal, type Goal, updateGoal } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, formValues, planningContext, runForm } from "@/lib/planning";

export async function createGoalAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  let created: Goal | undefined;
  const state = await runForm(values, async () => {
    created = await createGoal(ctx, values);
  });
  if (state.error || !created) return state;
  revalidatePath("/goals", "layout");
  redirect(`/goals/${created.id}`);
}

export async function updateGoalAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => updateGoal(ctx, values), "Saved.");
  revalidatePath("/goals", "layout");
  return state;
}
