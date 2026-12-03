"use server";

import { createOrganization, type Organization } from "@shipped/planning";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { orgCreation } from "@/lib/onboarding";
import { orgHref } from "@/lib/org";
import { type FormState, formValues, runForm } from "@/lib/planning";
import { requireSession } from "@/lib/session";

export async function createOrganizationAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const { user } = await requireSession();
  const creation = await orgCreation(user);
  if (!creation.allowed) {
    if (creation.reason === "taken") redirect("/");
    return { error: "You can't create an organization with this account." };
  }
  const values = formValues(form);
  let org: Organization | undefined;
  const state = await runForm(values, async () => {
    org = await createOrganization(
      { db: getDb(), client: "web", actor: { userId: user.id, name: user.name, role: "admin" } },
      values,
      { domain: creation.domain },
    );
  });
  if (state.error || !org) return state;
  redirect(orgHref(org.slug, "/welcome"));
}
