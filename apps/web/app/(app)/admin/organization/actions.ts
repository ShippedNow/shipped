"use server";

import { setupOrganization, updateOrganization } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, formValues, planningContext, runForm } from "@/lib/planning";

export async function setupOrganizationAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => setupOrganization(ctx, values));
  if (state.error) return state;
  revalidatePath("/", "layout");
  redirect("/admin/product-groups");
}

export async function updateOrganizationAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => updateOrganization(ctx, values), "Saved.");
  revalidatePath("/admin/organization");
  return state;
}
