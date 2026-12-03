import { findOpenInvitation } from "@shipped/auth";
import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { AcceptForm } from "./accept-form";

export const metadata: Metadata = { title: "Join", referrer: "no-referrer" };

type Params = Promise<{ token: string }>;

// Reached without a session (the proxy lets /invite/ through). The token is the only credential,
// so the page says nothing about the invitation unless it is valid.
export default async function InvitePage({ params }: { params: Params }) {
  const { token } = await params;
  const invitation = await findOpenInvitation(getDb(), token);

  if (!invitation)
    return (
      <section className="keel-panel auth-panel">
        <h1 className="keel-panel__title">This link no longer works</h1>
        <p>
          It has expired, was already used, or was replaced by a newer invitation. Ask whoever
          invited you for a new link.
        </p>
        <Link className="keel-btn" href="/sign-in">
          Go to sign in
        </Link>
      </section>
    );

  return (
    <section className="keel-panel auth-panel">
      <span className="keel-eyebrow">You're invited</span>
      <h1 className="keel-panel__title">Join your team on Shipped</h1>
      <p>
        Choose a password for <strong>{invitation.email}</strong>. You'll be signed in right after.
      </p>
      <AcceptForm token={token} defaultName={invitation.name ?? ""} />
    </section>
  );
}
