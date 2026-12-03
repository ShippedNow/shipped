"use server";

import {
  completeOnboarding,
  createGoal,
  createInitiative,
  createProductGroup,
  updateOrganization,
} from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { orgFromForm } from "@/lib/org";
import { type FormState, formValues, runForm } from "@/lib/planning";

// The first-run steps write through the same planning functions as the rest of the app; these
// wrappers only keep the person on /welcome and move them to the next step.

export async function saveOrganizationStep(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  const state = await runForm(values, () => updateOrganization(ctx, values));
  if (state.error) return state;
  revalidatePath(href("/"), "layout");
  redirect(href("/welcome?step=groups"));
}

export async function addGroupStep(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  const state = await runForm(
    values,
    () => createProductGroup(ctx, values),
    `Added ${values.name}.`,
  );
  revalidatePath(href("/welcome"));
  return state;
}

export async function saveLabelsStep(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  const state = await runForm(values, () => updateOrganization(ctx, values), "Saved.");
  revalidatePath(href("/"), "layout");
  return state;
}

export async function addGoalStep(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  const state = await runForm(values, () => createGoal(ctx, values), `Added “${values.title}”.`);
  revalidatePath(href("/welcome"));
  return state;
}

export async function addInitiativeStep(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form, ["goalIds"]);
  const state = await runForm(
    values,
    () => createInitiative(ctx, values),
    `Added “${values.title}”.`,
  );
  revalidatePath(href("/welcome"));
  return state;
}

export async function finishStep(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const state = await runForm({}, () => completeOnboarding(ctx));
  if (state.error) return state;
  revalidatePath(href("/"), "layout");
  redirect(href("/initiatives"));
}
