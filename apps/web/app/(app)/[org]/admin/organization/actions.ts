"use server";

import { setDomainJoin, updateOrganization } from "@shipped/planning";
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

export async function setDomainJoinAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { ctx, href } = await orgFromForm(form);
  const open = form.get("open") === "on";
  const state = await runForm(
    {},
    () => setDomainJoin(ctx, { open }),
    open ? "Colleagues can join on their own." : "Invitation only.",
  );
  revalidatePath(href("/admin/organization"));
  return state;
}
