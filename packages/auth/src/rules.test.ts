import { describe, expect, it } from "vitest";
import { MIN_PASSWORD_LENGTH, newPasswordProblem, PASSWORDS_DIFFER } from "./rules";

const ok = "x".repeat(MIN_PASSWORD_LENGTH);

describe("newPasswordProblem", () => {
  it("accepts a valid password typed the same twice", () => {
    expect(newPasswordProblem(ok, ok)).toBeNull();
  });

  it("refuses a confirmation that differs, even by one character", () => {
    expect(newPasswordProblem(ok, `${ok}y`)).toBe(PASSWORDS_DIFFER);
    expect(newPasswordProblem(ok, ok.toUpperCase())).toBe(PASSWORDS_DIFFER);
  });

  it("asks for the confirmation when it is missing", () => {
    expect(newPasswordProblem(ok, "")).toBe("Type the password again to confirm it.");
    expect(newPasswordProblem(ok, null)).toBe("Type the password again to confirm it.");
  });

  it("reports a weak password before a mismatch", () => {
    expect(newPasswordProblem("short", "other")).toBe(
      `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
    );
  });
});
