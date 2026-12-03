import { listMemberships } from "@shipped/planning";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { LAST_ORG_COOKIE, orgHref } from "@/lib/org";
import { requireSession } from "@/lib/session";

/**
 * "/" takes people to the organization they last opened, else their first one. Someone with no
 * organization yet goes to create one (or, if they can't, to a page that says so).
 */
export default async function Home() {
  const { user } = await requireSession();
  const orgs = await listMemberships(getDb(), user.id);
  if (orgs.length === 0) redirect("/orgs/new");
  const last = (await cookies()).get(LAST_ORG_COOKIE)?.value;
  const target = orgs.find((o) => o.slug === last) ?? orgs[0];
  redirect(orgHref(target?.slug ?? ""));
}
