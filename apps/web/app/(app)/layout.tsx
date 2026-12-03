import { SignOutButton } from "@/components/sign-out-button";
import { TopNav } from "@/components/top-nav";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireSession();
  const links = [
    { href: "/features", label: "Features" },
    { href: "/initiatives", label: "Initiatives" },
    { href: "/releases", label: "Releases" },
    { href: "/goals", label: "Goals" },
  ];
  if (user.role === "admin") links.push({ href: "/admin", label: "Admin" });

  return (
    <>
      <header className="keel-topbar">
        <span className="keel-topbar__name">Shipped</span>
        <TopNav links={links} />
        <div className="app-user">
          <span className="keel-meta">{user.name}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="app-main">{children}</main>
    </>
  );
}
