// Safe to import in the browser: no server dependencies.

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 256;

/** Returns why a password is unacceptable, or null when it is fine. */
export function passwordProblem(password: unknown): string | null {
  if (typeof password !== "string" || password.length === 0) return "Enter a password.";
  if (password.length < MIN_PASSWORD_LENGTH)
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password.length > MAX_PASSWORD_LENGTH)
    return `Use at most ${MAX_PASSWORD_LENGTH} characters.`;
  return null;
}

export const PASSWORDS_DIFFER =
  "The two passwords don't match. Type the same password in both boxes.";

/**
 * For any form where someone chooses a password: the password must be acceptable, and the
 * confirmation must be the same. Returns why not, or null when both are fine.
 */
export function newPasswordProblem(password: unknown, confirmation: unknown): string | null {
  const problem = passwordProblem(password);
  if (problem) return problem;
  if (typeof confirmation !== "string" || confirmation.length === 0)
    return "Type the password again to confirm it.";
  return password === confirmation ? null : PASSWORDS_DIFFER;
}

/** The error code sign-up answers with when the address already has a login (see index.ts). */
export const ACCOUNT_EXISTS = "USER_ALREADY_EXISTS";
