import { findOpenInvitation } from "@shipped/auth";
import type { Metadata } from "next";
import Link from "next/link";
import { SignOutButton } from "@/components/sign-out-button";
import { getDb } from "@/lib/db";
import { getSession } from "@/lib/session";
import { AcceptForm, JoinForm } from "./accept-form";

export const metadata: Metadata = { title: "Join", referrer: "no-referrer" };

type Params = Promise<{ token: string }>;

// Reached without a session (the proxy lets /invite/ through). The token is the only credential,
// so the page says nothing about the invitation unless it is valid. Three ways in: someone new
// chooses a password; someone with a login signs in first; someone signed in joins with a click.
export default async function InvitePage({ params }: { params: Params }) {
  const { token } = await params;
  const [invitation, session] = await Promise.all([
    findOpenInvitation(getDb(), token),
    getSession(),
  ]);

  if (!invitation)
    return (
      <section className="keel-panel auth-panel">
        <h1 className="keel-panel__title">This link no longer works</h1>
        <p>
          It has expired, was already used, or was replaced by a newer invitation. Ask whoever
          invited you for a new link.
        </p>
        <Link className="keel-btn" href={session ? "/" : "/sign-in"}>
          {session ? "Go to Shipped" : "Go to sign in"}
        </Link>
      </section>
    );

  const org = invitation.organizationName;
  const signInHref = `/sign-in?next=${encodeURIComponent(`/invite/${token}`)}`;

  if (session) {
    const matches = session.user.email.toLowerCase() === invitation.email;
    return (
      <section className="keel-panel auth-panel">
        <span className="keel-eyebrow">You're invited</span>
        <h1 className="keel-panel__title">Join {org} on Shipped</h1>
        {matches ? (
          <>
            <p>
              You're signed in as <strong>{session.user.email}</strong>. Joining adds {org} to your
              organizations; you can switch between them from the top bar.
            </p>
            <JoinForm token={token} orgName={org} />
          </>
        ) : (
          <>
            <p>
              This invitation is for <strong>{invitation.email}</strong>, but you're signed in as{" "}
              <strong>{session.user.email}</strong>. Sign out, then open the link again.
            </p>
            <SignOutButton />
          </>
        )}
      </section>
    );
  }

  if (invitation.accountExists)
    return (
      <section className="keel-panel auth-panel">
        <span className="keel-eyebrow">You're invited</span>
        <h1 className="keel-panel__title">Join {org} on Shipped</h1>
        <p>
          <strong>{invitation.email}</strong> already has a Shipped login. Sign in with it, and
          you'll come back here to join {org}.
        </p>
        <Link className="keel-btn keel-btn--primary" href={signInHref}>
          Sign in to join {org}
        </Link>
      </section>
    );

  return (
    <section className="keel-panel auth-panel">
      <span className="keel-eyebrow">You're invited</span>
      <h1 className="keel-panel__title">Join {org} on Shipped</h1>
      <p>
        Choose a password for <strong>{invitation.email}</strong>. You'll be signed in right after.
      </p>
      <AcceptForm token={token} defaultName={invitation.name ?? ""} />
    </section>
  );
}
