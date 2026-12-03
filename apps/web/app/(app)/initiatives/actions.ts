"use server";

import { createInitiative, type Initiative, updateInitiative } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, formValues, planningContext, runForm } from "@/lib/planning";

export async function createInitiativeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form, ["goalIds"]);
  let created: Initiative | undefined;
  const state = await runForm(values, async () => {
    created = await createInitiative(ctx, values);
  });
  if (state.error || !created) return state;
  revalidatePath("/initiatives");
  redirect(`/initiatives/${created.key}`);
}

export async function updateInitiativeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  // The archive button sends no goal fields, so only treat goalIds as a list when the form has it.
  const values = formValues(form, form.has("goalsShown") ? ["goalIds"] : []);
  delete values.goalsShown;
  const state = await runForm(values, () => updateInitiative(ctx, values), "Saved.");
  revalidatePath("/initiatives", "layout");
  return state;
}
