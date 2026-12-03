import {
  findOrganization,
  type Organization,
  type PlanningContext,
  PlanningError,
} from "@shipped/planning";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import { requireSession } from "./session";

export type FormState = {
  ok?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  /** Echoes what was sent, so a refused form keeps what the person typed. */
  values?: Record<string, string | string[]>;
};

/** The signed-in person as a planning actor, writing through the web client. */
export async function planningContext(): Promise<PlanningContext> {
  const { user } = await requireSession();
  return {
    db: getDb(),
    client: "web",
    actor: { userId: user.id, name: user.name, role: user.role },
  };
}

/** For planning pages: the organization, or off to set it up. */
export async function requireOrganizationPage(): Promise<Organization> {
  const org = await findOrganization(getDb());
  if (!org) redirect("/welcome");
  return org;
}

/** Form fields as a plain object. Names listed in `lists` keep every value (checkbox groups). */
export function formValues(
  form: FormData,
  lists: string[] = [],
): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(form.keys())) {
    if (key.startsWith("$")) continue; // React's own action fields
    out[key] = lists.includes(key) ? form.getAll(key).map(String) : String(form.get(key) ?? "");
  }
  for (const key of lists) out[key] ??= [];
  return out;
}

/**
 * Runs a planning write for a form. Expected failures come back as form state; anything else is
 * a bug and is thrown. Call redirect() after this returns, never inside `run`.
 */
export async function runForm(
  values: Record<string, string | string[]>,
  run: () => Promise<unknown>,
  ok?: string,
): Promise<FormState> {
  try {
    await run();
    return { ok };
  } catch (err) {
    if (err instanceof PlanningError)
      return { error: err.message, fieldErrors: err.fieldErrors, values };
    throw err;
  }
}
