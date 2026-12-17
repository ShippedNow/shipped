"use client";

import { authClient } from "@shipped/auth/client";
import { MIN_PASSWORD_LENGTH, newPasswordProblem } from "@shipped/auth/rules";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmPasswordField } from "@/components/confirm-password-field";

export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get("password"));
    const problem = newPasswordProblem(newPassword, form.get("confirmPassword"));
    if (problem) return setError(problem);
    setPending(true);
    setError(null);
    const { error } = await authClient.resetPassword({ newPassword, token });
    if (error) {
      setPending(false);
      setError(
        error.status === 400
          ? "This link has expired or was already used. Ask for a new one."
          : (error.message ?? "Could not set the password."),
      );
      return;
    }
    router.replace("/sign-in?reset=1");
  }

  return (
    <form className="keel-form" onSubmit={onSubmit}>
      <label className="keel-field">
        <span className="keel-field__label">New password</span>
        <input
          className="keel-input"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <span className="keel-meta">At least {MIN_PASSWORD_LENGTH} characters.</span>
      </label>
      <ConfirmPasswordField label="Confirm new password" />
      {error ? (
        <p className="keel-alert" role="alert">
          {error}
        </p>
      ) : null}
      <button className="keel-btn keel-btn--primary" type="submit" disabled={pending}>
        {pending ? "Saving" : "Set password"}
      </button>
    </form>
  );
}
