"use client";

import { MIN_PASSWORD_LENGTH } from "@shipped/auth/rules";
import { useActionState } from "react";
import { ConfirmPasswordField } from "@/components/confirm-password-field";
import type { FormState } from "@/lib/planning";
import { setPasswordAction } from "../actions";

export function SetPasswordForm({ users }: { users: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setPasswordAction, {});
  return (
    <form className="keel-form" action={action} key={state.ok}>
      <label className="keel-field">
        <span className="keel-field__label">Person</span>
        <select className="keel-input" name="userId" required>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </select>
      </label>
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
      </label>
      <ConfirmPasswordField label="Confirm new password" />
      {state.error && (
        <p className="keel-alert" role="alert">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p className="keel-meta" role="status">
          {state.ok}
        </p>
      )}
      <button className="keel-btn" type="submit" disabled={pending}>
        {pending ? "Setting" : "Set password"}
      </button>
    </form>
  );
}
