import { redirect } from "next/navigation";
import { requireOrgAdmin } from "@/lib/org";

type Params = Promise<{ org: string }>;

export default async function AdminHome({ params }: { params: Params }) {
  const { href } = await requireOrgAdmin(params);
  redirect(href("/admin/organization"));
}
