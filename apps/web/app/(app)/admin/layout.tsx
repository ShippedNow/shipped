import { TopNav } from "@/components/top-nav";
import { requireAdmin } from "@/lib/session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <>
      <TopNav
        className="app-subnav"
        label="Admin"
        links={[
          { href: "/admin/organization", label: "Organization" },
          { href: "/admin/product-groups", label: "Product groups" },
          { href: "/admin/users", label: "Team" },
          { href: "/admin/github", label: "GitHub" },
          { href: "/admin/instance", label: "Instance" },
        ]}
      />
      {children}
    </>
  );
}
