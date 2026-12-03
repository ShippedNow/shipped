"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { platformHref, platformUrl } from "@/lib/platform";

/**
 * Ends a support session: signs out of it (which deletes the session) and goes back to the
 * master admin area. Only impersonation sessions get this button.
 */
export async function stopImpersonatingAction(): Promise<void> {
  const h = await headers();
  const session = await getAuth().api.getSession({ headers: h });
  const impersonatedBy = (session?.session as { impersonatedBy?: string | null } | undefined)
    ?.impersonatedBy;
  if (session && impersonatedBy) await getAuth().api.signOut({ headers: h });
  const back = platformUrl();
  redirect(back.startsWith("http") ? back : platformHref("/users"));
}
