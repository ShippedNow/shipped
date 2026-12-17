import { TopNav } from "@/components/top-nav";
import { requireOrgAdmin } from "@/lib/org";

type Params = Promise<{ org: string }>;

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Params;
}) {
  const { href } = await requireOrgAdmin(params);
  const links = [
    { href: href("/admin/organization"), label: "Organization" },
    { href: href("/admin/product-groups"), label: "Product groups" },
    { href: href("/admin/users"), label: "Team" },
    { href: href("/admin/github"), label: "GitHub" },
  ];
  return (
    <>
      <TopNav className="app-subnav" label="Admin" links={links} />
      {children}
    </>
  );
}
