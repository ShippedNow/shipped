import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { passwordResetAvailable, signUpOpen } from "@/lib/auth";
import { mode } from "@/lib/mode";
import { onPlatformHost } from "@/lib/platform";
import { getSession, safeNext } from "@/lib/session";
import { setupOpen } from "@/lib/setup-code";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const adminHost = await onPlatformHost();
  // Self-hosted, an empty instance starts at setup. Hosted, only the admin host does: the app's
  // sign-in is for customers, who may arrive before the master admin exists.
  if ((mode() !== "hosted" || adminHost) && (await setupOpen())) redirect("/setup");
  if (await getSession()) redirect(next);
  const offerSignUp = signUpOpen() && !adminHost;

  return (
    <section className="keel-panel auth-panel">
      <h1 className="keel-panel__title">{adminHost ? "Master admin sign in" : "Sign in"}</h1>
      {params.created ? <p>Your admin account is ready. Sign in with it.</p> : null}
      {params.joined ? <p>Your account is ready. Sign in with the password you chose.</p> : null}
      {params.reset ? <p role="status">Password changed. Sign in with the new one.</p> : null}
      {params.exists ? (
        <p role="status">That email already has a Shipped account. Sign in with it instead.</p>
      ) : null}
      <SignInForm next={next} />
      <p className="keel-meta">
        {passwordResetAvailable() && <Link href="/forgot-password">Forgot your password?</Link>}
        {passwordResetAvailable() && offerSignUp && " · "}
        {offerSignUp && <Link href="/sign-up">Create an account</Link>}
      </p>
    </section>
  );
}
