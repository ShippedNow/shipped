import { hasAnyUser } from "@shipped/auth";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { getSession, safeNext } from "@/lib/session";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (!(await hasAnyUser(getDb()))) redirect("/setup");
  if (await getSession()) redirect(next);

  return (
    <section className="keel-panel auth-panel">
      <h1 className="keel-panel__title">Sign in</h1>
      {params.created ? <p>Your admin account is ready. Sign in with it.</p> : null}
      {params.joined ? <p>Your account is ready. Sign in with the password you chose.</p> : null}
      <SignInForm next={next} />
    </section>
  );
}
