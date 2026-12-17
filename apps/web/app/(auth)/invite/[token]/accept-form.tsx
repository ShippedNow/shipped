"use client";

import { MIN_PASSWORD_LENGTH } from "@shipped/auth/rules";
import Link from "next/link";
import { useActionState } from "react";
import { ConfirmPasswordField } from "@/components/confirm-password-field";
import { SignOutButton } from "@/components/sign-out-button";
import {
  type AcceptState,
  acceptInvitationAction,
  type JoinState,
  joinInvitationAction,
} from "./actions";

/** A new login: name and password. */
export function AcceptForm({ token, defaultName }: { token: string; defaultName: string }) {
  const [state, action, pending] = useActionState<AcceptState, FormData>(
    acceptInvitationAction,
    {},
  );
  if (state.gone || state.signIn)
    return (
      <>
        <p className="keel-alert" role="alert">
          {state.error}
        </p>
        <Link
          className="keel-btn keel-btn--primary"
          href={
            state.signIn ? `/sign-in?next=${encodeURIComponent(`/invite/${token}`)}` : "/sign-in"
          }
        >
          Sign in
        </Link>
      </>
    );
  return (
    <form className="keel-form" action={action}>
      <input type="hidden" name="token" value={token} />
      <label className="keel-field">
        <span className="keel-field__label">Your name</span>
        <input
          className="keel-input"
          name="name"
          autoComplete="name"
          defaultValue={state.name ?? defaultName}
          maxLength={120}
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
        {pending ? "Joining" : "Join"}
      </button>
    </form>
  );
}

/** Already signed in: one button. */
export function JoinForm({ token, orgName }: { token: string; orgName: string }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(joinInvitationAction, {});
  if (state.error)
    return (
      <>
        <p className="keel-alert" role="alert">
          {state.error}
        </p>
        {state.wrongAccount ? (
          <SignOutButton />
        ) : (
          <Link className="keel-btn" href="/">
            Go to Shipped
          </Link>
        )}
      </>
    );
  return (
    <form className="keel-form" action={action}>
      <input type="hidden" name="token" value={token} />
      <button className="keel-btn keel-btn--primary" type="submit" disabled={pending}>
        {pending ? "Joining" : `Join ${orgName}`}
      </button>
    </form>
  );
}
