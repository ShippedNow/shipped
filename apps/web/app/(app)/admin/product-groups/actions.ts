"use server";

import { createProductGroup, updateProductGroup } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { type FormState, formValues, planningContext, runForm } from "@/lib/planning";

export async function createProductGroupAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(
    values,
    () => createProductGroup(ctx, values),
    `Added ${values.name}.`,
  );
  revalidatePath("/admin/product-groups");
  return state;
}

export async function updateProductGroupAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => updateProductGroup(ctx, values), "Saved.");
  revalidatePath("/admin/product-groups");
  return state;
}

export async function archiveProductGroupAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const ctx = await planningContext();
  const values = formValues(form);
  const state = await runForm(values, () => updateProductGroup(ctx, values));
  revalidatePath("/admin/product-groups");
  return state;
}
