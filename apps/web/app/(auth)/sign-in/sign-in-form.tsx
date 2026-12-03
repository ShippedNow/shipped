"use client";

import { authClient } from "@shipped/auth/client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SignInForm({ next }: { next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    if (error) {
      setPending(false);
      setError(
        error.status === 429
          ? "Too many attempts. Wait a minute and try again."
          : error.status === 403
            ? "Confirm your email first. We've sent a new link; it works for an hour."
            : "That email and password do not match an account.",
      );
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form className="keel-form" onSubmit={onSubmit}>
      <label className="keel-field">
        <span className="keel-field__label">Email</span>
        <input className="keel-input" name="email" type="email" autoComplete="username" required />
      </label>
      <label className="keel-field">
        <span className="keel-field__label">Password</span>
        <input
          className="keel-input"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      {error ? (
        <p className="keel-alert" role="alert">
          {error}
        </p>
      ) : null}
      <button className="keel-btn keel-btn--primary" type="submit" disabled={pending}>
        {pending ? "Signing in" : "Sign in"}
      </button>
    </form>
  );
}
