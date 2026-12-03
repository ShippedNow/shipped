"use server";

import { createInitiative, type Initiative, updateInitiative } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { orgFromForm } from "@/lib/org";
import { type FormState, formValues, runForm } from "@/lib/planning";

export async function createInitiativeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form, ["goalIds"]);
  let created: Initiative | undefined;
  const state = await runForm(values, async () => {
    created = await createInitiative(ctx, values);
  });
  if (state.error || !created) return state;
  revalidatePath(href("/initiatives"));
  redirect(href(`/initiatives/${created.key}`));
}

export async function updateInitiativeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  // The archive button sends no goal fields, so only treat goalIds as a list when the form has it.
  const values = formValues(form, form.has("goalsShown") ? ["goalIds"] : []);
  delete values.goalsShown;
  const state = await runForm(values, () => updateInitiative(ctx, values), "Saved.");
  revalidatePath(href("/initiatives"), "layout");
  return state;
}
