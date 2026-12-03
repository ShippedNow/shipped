import type { Db } from "@shipped/db";

export type Client = "web" | "mcp" | "import" | "system";

export type Actor = {
  userId: string;
  name: string;
  /** Instance role from sign-in: "admin" or "user". Per-group roles come later (ADM-2). */
  role: string | null | undefined;
};

/** Everything a planning write needs: where to write, who is writing and through what. */
export type PlanningContext = {
  db: Db;
  actor: Actor;
  client: Client;
};

export type PlanningErrorCode = "invalid" | "not_found" | "conflict" | "forbidden" | "not_set_up";

/** An expected failure with a message fit to show people. Anything else is a bug. */
export class PlanningError extends Error {
  readonly code: PlanningErrorCode;
  readonly fieldErrors: Record<string, string>;

  constructor(code: PlanningErrorCode, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = "PlanningError";
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function invalid(field: string, message: string): PlanningError {
  return new PlanningError("invalid", message, { [field]: message });
}

export function notFound(what: string): PlanningError {
  return new PlanningError("not_found", `That ${what} does not exist.`);
}

export function conflict(what: string): PlanningError {
  return new PlanningError(
    "conflict",
    `Someone changed this ${what} after you opened it. Reload to see their changes, then make yours again.`,
  );
}

export function isAdmin(actor: Actor): boolean {
  return actor.role === "admin";
}

/**
 * Who may write planning data. Until per-group roles exist (ADM-2), every signed-in person may.
 * Keep every check going through here so roles replace it in one place.
 */
export function assertCanEditPlanning(_ctx: PlanningContext, _productGroupId?: string | null) {}

/** Organization settings and product groups are admin-only. */
export function assertAdmin(ctx: PlanningContext) {
  if (!isAdmin(ctx.actor)) throw new PlanningError("forbidden", "Only an admin can change this.");
}
