import type { Metadata } from "next";
import { SignOutButton } from "@/components/sign-out-button";
import { TopNav } from "@/components/top-nav";
import { appUrl } from "@/lib/auth";
import { platformHref, requirePlatformAdmin } from "@/lib/platform";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "Master admin", template: "%s · Master admin" },
};

/** The master admin area: every organization and login on this Shipped, for the people who run it. */
export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const { session } = await requirePlatformAdmin();
  const links = [
    { href: platformHref("/orgs"), label: "Organizations" },
    { href: platformHref("/users"), label: "Users" },
    { href: platformHref("/admins"), label: "Master admins" },
    { href: platformHref("/domains"), label: "Email domains" },
    { href: platformHref("/activity"), label: "Activity" },
    { href: platformHref("/instance"), label: "Instance" },
  ];
  return (
    <>
      <header className="keel-topbar">
        <a className="keel-topbar__name" href={platformHref("/")}>
          Shipped <span className="keel-meta">master admin</span>
        </a>
        <TopNav links={links} label="Master admin" />
        <div className="app-user">
          <a className="keel-btn keel-btn--quiet" href={appUrl("/")}>
            Open the app
          </a>
          <span className="keel-meta">{session.user.email}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="app-main">{children}</main>
    </>
  );
}
