"use client";

import { MIN_PASSWORD_LENGTH } from "@shipped/auth/rules";
import { useActionState } from "react";
import { ConfirmPasswordField } from "@/components/confirm-password-field";
import { type SetupState, setupAction } from "./actions";

export function SetupForm({ submit = "Create admin" }: { submit?: string }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(setupAction, {});
  return (
    <form className="keel-form" action={action}>
      <label className="keel-field">
        <span className="keel-field__label">Setup code</span>
        <input className="keel-input" name="code" autoComplete="off" required />
      </label>
      <label className="keel-field">
        <span className="keel-field__label">Name</span>
        <input
          className="keel-input"
          name="name"
          autoComplete="name"
          defaultValue={state.values?.name}
          required
        />
      </label>
      <label className="keel-field">
        <span className="keel-field__label">Email</span>
        <input
          className="keel-input"
          name="email"
          type="email"
          autoComplete="username"
          defaultValue={state.values?.email}
          required
        />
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
      {state.error ? (
        <p className="keel-alert" role="alert">
          {state.error}
        </p>
      ) : null}
      <button className="keel-btn keel-btn--primary" type="submit" disabled={pending}>
        {pending ? "Creating" : submit}
      </button>
    </form>
  );
}
