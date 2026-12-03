import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { signUpOpen } from "@/lib/auth";
import { getSession } from "@/lib/session";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Create an account" };

// Public sign-up exists only on the hosted service. Elsewhere this page is a 404 and people
// join by invitation.
export default async function SignUpPage() {
  if (!signUpOpen()) notFound();
  if (await getSession()) redirect("/");
  return (
    <section className="keel-panel auth-panel">
      <h1 className="keel-panel__title">Create your Shipped account</h1>
      <p>
        Use your work email. If your company already uses Shipped, you'll join it; if not, you'll
        set it up.
      </p>
      <SignUpForm />
      <p className="keel-meta">
        Already have an account? <Link href="/sign-in">Sign in</Link>
      </p>
    </section>
  );
}
