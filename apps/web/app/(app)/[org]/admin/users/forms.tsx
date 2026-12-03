"use client";

import { useActionState, useState } from "react";
import { OrgField } from "@/components/org-context";
import {
  type FormState,
  inviteAction,
  removeMemberAction,
  revokeInviteAction,
  setRoleAction,
} from "./actions";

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
        <OrgField />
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
          <select className="keel-input" name="role" defaultValue="member">
            <option value="member">Member: plans and edits</option>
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
      <OrgField />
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
      hidden={{ userId, role: admin ? "member" : "admin" }}
      label={admin ? "Make member" : "Make admin"}
      pending="Changing"
    />
  );
}

/** Takes this organization away from them. Their login and other organizations stay. */
export function RemoveMemberButton({ userId }: { userId: string }) {
  return (
    <SmallButton
      action={removeMemberAction}
      hidden={{ userId }}
      label="Remove"
      pending="Removing"
    />
  );
}
