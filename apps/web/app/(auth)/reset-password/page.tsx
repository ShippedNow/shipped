import type { Metadata } from "next";
import Link from "next/link";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

type Search = Promise<{ token?: string; error?: string }>;

/** Better Auth's emailed link checks the token, then lands here with ?token= or ?error=. */
export default async function ResetPasswordPage({ searchParams }: { searchParams: Search }) {
  const { token, error } = await searchParams;
  if (!token || error)
    return (
      <section className="keel-panel auth-panel">
        <h1 className="keel-panel__title">This link no longer works</h1>
        <p>Reset links work once, for an hour. Ask for a new one.</p>
        <Link className="keel-btn" href="/forgot-password">
          Send a new link
        </Link>
      </section>
    );
  return (
    <section className="keel-panel auth-panel">
      <h1 className="keel-panel__title">Choose a new password</h1>
      <p>This signs you out on every other device.</p>
      <ResetForm token={token} />
    </section>
  );
}
