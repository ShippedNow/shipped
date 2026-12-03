"use client";

import { authClient } from "@shipped/auth/client";
import { useState } from "react";

export function ForgotForm() {
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setPending(true);
    setError(null);
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: "/reset-password",
    });
    setPending(false);
    if (error?.status === 429) return setError("Too many attempts. Wait a minute and try again.");
    // The same answer whether or not the address has an account.
    setDone(true);
  }

  if (done)
    return (
      <p role="status">
        If that address has an account, a reset link is on its way. It works for an hour.
      </p>
    );
  return (
    <form className="keel-form" onSubmit={onSubmit}>
      <label className="keel-field">
        <span className="keel-field__label">Email</span>
        <input className="keel-input" name="email" type="email" autoComplete="username" required />
      </label>
      {error ? (
        <p className="keel-alert" role="alert">
          {error}
        </p>
      ) : null}
      <button className="keel-btn keel-btn--primary" type="submit" disabled={pending}>
        {pending ? "Sending" : "Send reset link"}
      </button>
    </form>
  );
}
