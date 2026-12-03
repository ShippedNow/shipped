/**
 * How this deployment runs. "hosted" is the shared service at app.shipped.now, where many
 * customers each have organizations; "self-hosted" is one customer's own copy. The code is the
 * same; only who may create organizations (and, later, public sign-up) differs.
 */
export type Mode = "hosted" | "self-hosted";

export function mode(): Mode {
  return process.env.SHIPPED_MODE === "hosted" ? "hosted" : "self-hosted";
}

/** Hosted: anyone signed in. Self-hosted: platform admins, the people who run the instance. */
export function canCreateOrganization(user: { role?: string | null }): boolean {
  return mode() === "hosted" || user.role === "admin";
}
