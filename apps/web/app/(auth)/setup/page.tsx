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
      <h1 className="keel-panel__title">Create the first admin</h1>
      {setupCodeConfigured() ? (
        <>
          <p>
            This instance has no users yet. The admin you create here adds everyone else. The setup
            code is the instance's SHIPPED_SETUP_CODE secret.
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
