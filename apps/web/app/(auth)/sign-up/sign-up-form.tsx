"use client";

import { authClient } from "@shipped/auth/client";
import { MIN_PASSWORD_LENGTH, newPasswordProblem } from "@shipped/auth/rules";
import { useState } from "react";
import { ConfirmPasswordField } from "@/components/confirm-password-field";

export function SignUpForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    const problem = newPasswordProblem(password, form.get("confirmPassword"));
    if (problem) return setError(problem);
    setPending(true);
    setError(null);
    const { error } = await authClient.signUp.email({
      name: String(form.get("name")).trim(),
      email,
      password,
      // Where the confirmation link lands, signed in.
      callbackURL: "/",
    });
    setPending(false);
    if (error) {
      setError(
        error.status === 429
          ? "Too many attempts. Wait a minute and try again."
          : error.code === "USER_ALREADY_EXISTS" || error.status === 422
            ? "That email already has an account. Sign in instead, or reset the password."
            : (error.message ?? "Could not create the account."),
      );
      return;
    }
    setSentTo(email);
  }

  if (sentTo)
    return (
      <div className="keel-stack" role="status">
        {/* The same words whether or not the address already has a login, so this page never
            tells anyone who has an account. The email itself says which case it is. */}
        <p>
          Check your email. We sent a message to <strong>{sentTo}</strong> with the next step: a
          link to confirm your address, or, if it already has an account, a link to sign in.
        </p>
        <p className="keel-meta">
          Nothing arrived? Check spam. Confirmation links work for an hour; sign in to get a new
          one.
        </p>
      </div>
    );

  return (
    <form className="keel-form" onSubmit={onSubmit}>
      <label className="keel-field">
        <span className="keel-field__label">Your name</span>
        <input className="keel-input" name="name" autoComplete="name" maxLength={120} required />
      </label>
      <label className="keel-field">
        <span className="keel-field__label">Work email</span>
        <input
          className="keel-input"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="you@company.com"
          required
        />
        <span className="keel-meta">Personal addresses like Gmail or Outlook can't be used.</span>
      </label>
      <label className="keel-field">
        <span className="keel-field__label">Password</span>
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
      <ConfirmPasswordField />
      {error ? (
        <p className="keel-alert" role="alert">
          {error}
        </p>
      ) : null}
      <button className="keel-btn keel-btn--primary" type="submit" disabled={pending}>
        {pending ? "Creating" : "Create account"}
      </button>
    </form>
  );
}
