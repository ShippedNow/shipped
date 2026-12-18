"use client";

import { authClient } from "@shipped/auth/client";
import { ACCOUNT_EXISTS, MIN_PASSWORD_LENGTH, newPasswordProblem } from "@shipped/auth/rules";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmPasswordField } from "@/components/confirm-password-field";
import { handOverSignInEmail } from "@/lib/sign-in-email";

export function SignUpForm() {
  const router = useRouter();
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
    if (error?.code === ACCOUNT_EXISTS) {
      // Already has a login: straight to sign-in, with the address filled in there.
      handOverSignInEmail(email);
      router.push("/sign-in?exists=1");
      return;
    }
    setPending(false);
    if (error) {
      setError(
        error.status === 429
          ? "Too many attempts. Wait a minute and try again."
          : (error.message ?? "Could not create the account."),
      );
      return;
    }
    setSentTo(email);
  }

  if (sentTo)
    return (
      <div className="keel-stack" role="status">
        <p>
          We sent a confirmation link to <strong>{sentTo}</strong>. Open it to finish; it works for
          an hour.
        </p>
        <p className="keel-meta">Nothing arrived? Check spam, or sign in to get a new link.</p>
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
