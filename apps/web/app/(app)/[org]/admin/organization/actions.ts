"use server";

import { updateOrganization } from "@shipped/planning";
import { revalidatePath } from "next/cache";
import { orgFromForm } from "@/lib/org";
import { type FormState, formValues, runForm } from "@/lib/planning";

export async function updateOrganizationAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const values = formValues(form);
  const state = await runForm(values, () => updateOrganization(ctx, values), "Saved.");
  revalidatePath(href("/"), "layout");
  return state;
}
