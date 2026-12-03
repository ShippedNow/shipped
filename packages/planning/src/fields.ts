import { z } from "zod";
import { PlanningError } from "./context";

// Field schemas shared by every planning operation. Inputs may come from a form (strings, with
// "" meaning empty) or from an MCP tool (JSON). Optional fields: undefined leaves the value as it
// is on update; null or "" clears it.

const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

export function requiredText(label: string, max: number) {
  return z
    .string({ error: `Enter a ${label}.` })
    .trim()
    .min(1, { error: `Enter a ${label}.` })
    .max(max, { error: `Keep the ${label} under ${max} characters.` });
}

export function optionalText(label: string, max: number) {
  return z.preprocess(
    blankToNull,
    z
      .string()
      .trim()
      .max(max, { error: `Keep the ${label} under ${max} characters.` })
      .nullable()
      .optional(),
  );
}

export function optionalId(label: string) {
  return z.preprocess(
    blankToNull,
    z
      .uuid({ error: `Choose a ${label}.` })
      .nullable()
      .optional(),
  );
}

export function requiredId(label: string) {
  return z.uuid({ error: `Choose a ${label}.` });
}

function isRealDate(v: string): boolean {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** A calendar date as YYYY-MM-DD. */
export function optionalDate(label: string) {
  return z.preprocess(
    blankToNull,
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { error: `Enter the ${label} as YYYY-MM-DD.` })
      .refine(isRealDate, { error: `The ${label} is not a real date.` })
      .nullable()
      .optional(),
  );
}

/** Updates carry the version that was read, so a stale edit is refused instead of lost. */
export const versionField = z.coerce.number({ error: "Missing version." }).int().positive();

/** Form checkboxes send "on"; MCP sends booleans. */
export const optionalBoolean = z.preprocess(
  (v) => (v === "on" || v === "true" ? true : v === "false" || v === "" ? false : v),
  z.boolean().optional(),
);

/** A list of ids. Forms send repeated fields; MCP sends an array. */
export function idList(label: string) {
  return z.preprocess(
    (v) => (v == null ? undefined : (Array.isArray(v) ? v : [v]).filter((x) => x !== "")),
    z
      .array(z.uuid({ error: `Choose a ${label}.` }))
      .max(100)
      .optional(),
  );
}

/** Parses input, turning problems into one PlanningError with a message per field. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join(".") || "_";
    fieldErrors[key] ??= issue.message;
  }
  const first = Object.values(fieldErrors)[0] ?? "Check the highlighted fields.";
  throw new PlanningError("invalid", first, fieldErrors);
}

/** The fields whose values differ, as before and after maps for the audit log. */
export function diff(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): { before: Record<string, unknown>; after: Record<string, unknown> } | null {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const key of Object.keys(after)) {
    const was = normalize(before[key]);
    const now = normalize(after[key]);
    if (JSON.stringify(was) !== JSON.stringify(now)) {
      b[key] = was;
      a[key] = now;
    }
  }
  return Object.keys(a).length ? { before: b, after: a } : null;
}

function normalize(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return [...v].sort();
  return v ?? null;
}
