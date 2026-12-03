"use client";

import { MIN_PASSWORD_LENGTH } from "@shipped/auth/rules";
import { useActionState, useState } from "react";
import {
  createUserAction,
  type FormState,
  inviteAction,
  revokeInviteAction,
  setAccessAction,
  setPasswordAction,
  setRoleAction,
} from "./actions";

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

function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="keel-stack" style={{ gap: 8 }}>
      <input
        className="keel-input"
        readOnly
        value={link}
        aria-label="Invitation link"
        onFocus={(e) => e.currentTarget.select()}
        style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}
      />
      <div className="keel-cluster">
        <button
          className="keel-btn"
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
    </div>
  );
}

/** Invite someone by email. The link is shown once, for the admin to send themselves. */
export function InviteForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(inviteAction, {});
  return (
    <div className="keel-stack">
      <form className="keel-form" action={action} key={state.link}>
        <label className="keel-field">
          <span className="keel-field__label">Email</span>
          <input className="keel-input" name="email" type="email" required />
        </label>
        <label className="keel-field">
          <span className="keel-field__label">Name (optional)</span>
          <input className="keel-input" name="name" maxLength={120} />
          <span className="keel-field__hint">They can change it when they join.</span>
        </label>
        <label className="keel-field">
          <span className="keel-field__label">Role</span>
          <select className="keel-input" name="role" defaultValue="user">
            <option value="user">Member: plans and edits</option>
            <option value="admin">Admin: also manages the team and settings</option>
          </select>
        </label>
        {state.error && (
          <p className="keel-alert" role="alert">
            {state.error}
          </p>
        )}
        <button className="keel-btn keel-btn--primary" type="submit" disabled={pending}>
          {pending ? "Creating link" : "Create invitation link"}
        </button>
      </form>
      {state.link && (
        <div className="keel-stack" role="status">
          <p className="keel-meta">{state.ok}</p>
          <CopyLink link={state.link} />
        </div>
      )}
    </div>
  );
}

function SmallButton({
  action,
  hidden,
  label,
  pending: pendingLabel,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  hidden: Record<string, string>;
  label: string;
  pending: string;
}) {
  const [state, run, pending] = useActionState<FormState, FormData>(action, {});
  return (
    <form action={run} className="keel-stack" style={{ gap: 4 }}>
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button className="keel-btn keel-btn--quiet" type="submit" disabled={pending}>
        {pending ? pendingLabel : label}
      </button>
      {state.error && (
        <span className="keel-field__error" role="alert">
          {state.error}
        </span>
      )}
    </form>
  );
}

export function RevokeInviteButton({ id }: { id: string }) {
  return (
    <SmallButton action={revokeInviteAction} hidden={{ id }} label="Revoke" pending="Revoking" />
  );
}

export function RoleButton({ userId, role }: { userId: string; role: string }) {
  const admin = role === "admin";
  return (
    <SmallButton
      action={setRoleAction}
      hidden={{ userId, role: admin ? "user" : "admin" }}
      label={admin ? "Make member" : "Make admin"}
      pending="Changing"
    />
  );
}

export function AccessButton({ userId, banned }: { userId: string; banned: boolean }) {
  return (
    <SmallButton
      action={setAccessAction}
      hidden={{ userId, access: banned ? "restore" : "remove" }}
      label={banned ? "Restore access" : "Remove access"}
      pending={banned ? "Restoring" : "Removing"}
    />
  );
}
