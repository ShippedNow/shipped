import { requireOrgAdmin } from "@/lib/org";

type Params = Promise<{ org: string }>;

/** Admin pages are for organization admins. The sidebar's Organization group links to each. */
export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Params;
}) {
  await requireOrgAdmin(params);
  return children;
}
