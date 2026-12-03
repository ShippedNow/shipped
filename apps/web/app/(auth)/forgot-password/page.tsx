import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { passwordResetAvailable } from "@/lib/auth";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  if (!passwordResetAvailable()) notFound();
  return (
    <section className="keel-panel auth-panel">
      <h1 className="keel-panel__title">Reset your password</h1>
      <p>Enter your email and we'll send a link to choose a new password.</p>
      <ForgotForm />
      <p className="keel-meta">
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </section>
  );
}
