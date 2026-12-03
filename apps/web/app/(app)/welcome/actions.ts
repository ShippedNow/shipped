"use server";

import {
  completeOnboarding,
  createGoal,
  createInitiative,
  createProductGroup,
  findOrganization,
  setupOrganization,
  updateOrganization,
} from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { type FormState, formValues, planningContext, runForm } from "@/lib/planning";

// The first-run steps write through the same planning functions as the rest of the app; these
// wrappers only keep the person on /welcome and move them to the next step.

export async function saveOrganizationStep(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const exists = await findOrganization(getDb());
  const state = await runForm(values, () =>
    exists ? updateOrganization(ctx, values) : setupOrganization(ctx, values),
  );
  if (state.error) return state;
  revalidatePath("/", "layout");
  redirect("/welcome?step=groups");
}

export async function addGroupStep(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(
    values,
    () => createProductGroup(ctx, values),
    `Added ${values.name}.`,
  );
  revalidatePath("/welcome");
  return state;
}

export async function saveLabelsStep(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => updateOrganization(ctx, values), "Saved.");
  revalidatePath("/", "layout");
  return state;
}

export async function addGoalStep(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => createGoal(ctx, values), `Added “${values.title}”.`);
  revalidatePath("/welcome");
  return state;
}

export async function addInitiativeStep(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form, ["goalIds"]);
  const state = await runForm(
    values,
    () => createInitiative(ctx, values),
    `Added “${values.title}”.`,
  );
  revalidatePath("/welcome");
  return state;
}

export async function finishStep(_prev: FormState, _form: FormData): Promise<FormState> {
  const ctx = await planningContext();
  const state = await runForm({}, () => completeOnboarding(ctx));
  if (state.error) return state;
  revalidatePath("/", "layout");
  redirect("/initiatives");
}
