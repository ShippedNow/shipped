import { hasAnyUser } from "@shipped/auth";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { setupCodeConfigured } from "@/lib/setup-code";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Set up" };

export default async function SetupPage() {
  if (await hasAnyUser(getDb())) redirect("/sign-in");

  return (
    <section className="keel-panel auth-panel">
      <span className="keel-eyebrow">Step 1 of 5</span>
      <h1 className="keel-panel__title">Create your admin account</h1>
      {setupCodeConfigured() ? (
        <>
          <p>
            Welcome to Shipped. This instance has no one on it yet, so start with your own account.
            You'll set up your organization and invite your team next. The setup code is the
            instance's SHIPPED_SETUP_CODE secret, so only whoever deployed it can claim it.
          </p>
          <SetupForm />
        </>
      ) : (
        <p className="keel-alert">
          Setup is closed because SHIPPED_SETUP_CODE is not set. Set it on the instance, then reload
          this page.
        </p>
      )}
    </section>
  );
}
