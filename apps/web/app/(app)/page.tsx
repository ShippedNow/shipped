import { emailDomain, isWorkDomain } from "@shipped/auth";
import { joinByDomain, listMemberships } from "@shipped/planning";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { mode } from "@/lib/mode";
import { LAST_ORG_COOKIE, orgHref } from "@/lib/org";
import { requireSession } from "@/lib/session";

/**
 * "/" takes people to the organization they last opened, else their first one.
 *
 * Hosted, it first joins them to their company's organization (by email domain) if they aren't
 * in it and its admins allow that; a new colleague lands straight in it. Someone whose domain
 * has no organization yet goes to create it.
 */
export default async function Home() {
  const { user } = await requireSession();
  const db = getDb();
  if (mode() === "hosted" && user.emailVerified) {
    const domain = emailDomain(user.email);
    if (domain && (await isWorkDomain(db, domain))) {
      const result = await joinByDomain(db, { userId: user.id, name: user.name, domain });
      if (result.status === "joined") redirect(orgHref(result.organization.slug));
    }
  }
  const orgs = await listMemberships(db, user.id);
  if (orgs.length === 0) redirect("/orgs/new");
  const last = (await cookies()).get(LAST_ORG_COOKIE)?.value;
  const target = orgs.find((o) => o.slug === last) ?? orgs[0];
  redirect(orgHref(target?.slug ?? ""));
}
