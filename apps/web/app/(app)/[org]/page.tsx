import { isOnboarded } from "@shipped/planning";
import { redirect } from "next/navigation";
import { requireOrg } from "@/lib/org";

type Params = Promise<{ org: string }>;

/** Admins land on the first-run steps until they finish or skip them; everyone else on features. */
export default async function OrgHome({ params }: { params: Params }) {
  const { org, isAdmin, href } = await requireOrg(params);
  if (isAdmin && !isOnboarded(org)) redirect(href("/welcome"));
  redirect(href("/features"));
}
