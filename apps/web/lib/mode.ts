/**
 * How this deployment runs. "hosted" is the shared service at app.shipped.now, where many
 * customers each have organizations; "self-hosted" is one customer's own copy. The code is the
 * same; public sign-up, organizations by email domain and who may create organizations differ
 * (see onboarding.ts).
 */
export type Mode = "hosted" | "self-hosted";

export function mode(): Mode {
  return process.env.SHIPPED_MODE === "hosted" ? "hosted" : "self-hosted";
}
