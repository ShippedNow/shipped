import { findOrganization, isOnboarded } from "@shipped/planning";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

/** Admins land on the first-run steps until they finish or skip them; everyone else on features. */
export default async function Home() {
  const { user } = await requireSession();
  const org = await findOrganization(getDb());
  if (!org || (user.role === "admin" && !isOnboarded(org))) redirect("/welcome");
  redirect("/features");
}
