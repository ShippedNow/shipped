"use client";

import { MIN_PASSWORD_LENGTH } from "@shipped/auth/rules";
import { useActionState } from "react";
import { createUserAction, type FormState, setPasswordAction } from "./actions";

function Result({ state }: { state: FormState }) {
  if (state.error)
    return (
      <p className="keel-alert" role="alert">
        {state.error}
      </p>
    );
  if (state.ok)
    return (
      <p className="keel-meta" role="status">
        {state.ok}
      </p>
    );
  return null;
}

export function CreateUserForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createUserAction, {});
  return (
    <form className="keel-form" action={action} key={state.ok}>
      <label className="keel-field">
        <span className="keel-field__label">Name</span>
        <input className="keel-input" name="name" required />
      </label>
      <label className="keel-field">
        <span className="keel-field__label">Email</span>
        <input className="keel-input" name="email" type="email" required />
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
      </label>
      <label className="keel-field">
        <span className="keel-field__label">Role</span>
        <select className="keel-input" name="role" defaultValue="user">
          <option value="user">User</option>
          <option value="admin">Admin</option>
        </select>
      </label>
      <Result state={state} />
      <button className="keel-btn keel-btn--primary" type="submit" disabled={pending}>
        {pending ? "Adding" : "Add person"}
      </button>
    </form>
  );
}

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
      <Result state={state} />
      <button className="keel-btn" type="submit" disabled={pending}>
        {pending ? "Setting" : "Set password"}
      </button>
    </form>
  );
}
