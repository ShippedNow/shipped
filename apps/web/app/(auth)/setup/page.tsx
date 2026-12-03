import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { mode } from "@/lib/mode";
import { onPlatformHost, platformHost } from "@/lib/platform";
import { setupCodeConfigured, setupOpen } from "@/lib/setup-code";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Set up" };

export default async function SetupPage() {
  const hosted = mode() === "hosted";
  // Hosted, setup makes the master admin, and belongs on the admin host when there is one.
  if (hosted && platformHost() && !(await onPlatformHost())) notFound();
  if (!(await setupOpen())) redirect("/sign-in");

  if (hosted)
    return (
      <section className="keel-panel auth-panel">
        <h1 className="keel-panel__title">Create the master admin</h1>
        {setupCodeConfigured() ? (
          <>
            <p>
              The master admin sees every organization and login on this Shipped and can add other
              master admins. The setup code is the SHIPPED_SETUP_CODE secret, so only whoever
              deployed Shipped can claim it. Customers don't use this page; they sign up.
            </p>
            <SetupForm submit="Create master admin" />
          </>
        ) : (
          <p className="keel-alert">
            Setup is closed because SHIPPED_SETUP_CODE is not set. Set it, then reload this page.
          </p>
        )}
      </section>
    );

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
