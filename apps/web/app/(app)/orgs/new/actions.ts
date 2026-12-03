"use server";

import { createOrganization, type Organization } from "@shipped/planning";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { canCreateOrganization } from "@/lib/mode";
import { orgHref } from "@/lib/org";
import { type FormState, formValues, runForm } from "@/lib/planning";
import { requireSession } from "@/lib/session";

export async function createOrganizationAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { user } = await requireSession();
  if (!canCreateOrganization(user))
    return { error: "Only the people who run this instance can create organizations." };
  const values = formValues(form);
  let org: Organization | undefined;
  const state = await runForm(values, async () => {
    org = await createOrganization(
      { db: getDb(), client: "web", actor: { userId: user.id, name: user.name, role: "admin" } },
      values,
    );
  });
  if (state.error || !org) return state;
  redirect(orgHref(org.slug, "/welcome"));
}
