import { type PlanningContext, PlanningError } from "@shipped/planning";
import { orgFromForm } from "./org";

export type FormState = {
  ok?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  /** Echoes what was sent, so a refused form keeps what the person typed. */
  values?: Record<string, string | string[]>;
};

/**
 * The signed-in person as a planning actor in the organization the form was posted from. The
 * membership is checked here, from the session, never taken from the form.
 */
export async function planningContext(form: FormData): Promise<PlanningContext> {
  return (await orgFromForm(form)).ctx;
}

/** Form fields as a plain object. Names listed in `lists` keep every value (checkbox groups). */
export function formValues(
  form: FormData,
  lists: string[] = [],
): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(form.keys())) {
    if (key.startsWith("$")) continue; // React's own action fields
    if (key === "_org") continue; // which organization; read by orgFromForm, not a field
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
