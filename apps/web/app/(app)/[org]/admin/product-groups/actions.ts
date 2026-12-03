"use server";

import { createProductGroup, updateProductGroup } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { orgFromForm } from "@/lib/org";
import { type FormState, formValues, runForm } from "@/lib/planning";

export async function createProductGroupAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  const state = await runForm(
    values,
    () => createProductGroup(ctx, values),
    `Added ${values.name}.`,
  );
  revalidatePath(href("/admin/product-groups"));
  return state;
}

export async function updateProductGroupAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  const state = await runForm(values, () => updateProductGroup(ctx, values), "Saved.");
  revalidatePath(href("/admin/product-groups"));
  return state;
}

export async function archiveProductGroupAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  const state = await runForm(values, () => updateProductGroup(ctx, values));
  revalidatePath(href("/admin/product-groups"));
  return state;
}
