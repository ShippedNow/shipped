"use server";

import { createGoal, updateGoal } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { type FormState, formValues, planningContext, runForm } from "@/lib/planning";

export async function createGoalAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => createGoal(ctx, values), `Added "${values.title}".`);
  revalidatePath("/goals", "layout");
  return state;
}

export async function updateGoalAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => updateGoal(ctx, values), "Saved.");
  revalidatePath("/goals", "layout");
  return state;
}
