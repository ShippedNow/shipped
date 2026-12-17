import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AppShell, type ShellGroup } from "@/components/app-shell";
import { SignOutButton } from "@/components/sign-out-button";
import { appUrl } from "@/lib/auth";
import { platformHref, requirePlatformAdmin } from "@/lib/platform";
import { SIDEBAR_COOKIE } from "@/lib/sidebar-cookie";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "Master admin", template: "%s · Master admin" },
};

/** The master admin area: every organization and login on this Shipped, for the people who run it. */
export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const { session } = await requirePlatformAdmin();
  const groups: ShellGroup[] = [
    {
      label: "Master admin",
      links: [
        { href: platformHref("/orgs"), label: "Organizations", icon: "orgs" },
        { href: platformHref("/users"), label: "Users", icon: "users" },
        { href: platformHref("/admins"), label: "Master admins", icon: "admins" },
        { href: platformHref("/domains"), label: "Email domains", icon: "domains" },
        { href: platformHref("/activity"), label: "Activity", icon: "activity" },
        { href: platformHref("/instance"), label: "Instance", icon: "instance" },
      ],
    },
  ];
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  return (
    <AppShell
      label="Master admin"
      head={
        <a
          className="app-orgswitch__current"
          href={platformHref("/")}
          style={{ color: "var(--ink)", textDecoration: "none" }}
        >
          <span className="app-orgmark" aria-hidden="true">
            S
          </span>
          <span className="keel-topbar__name">
            Shipped <span className="keel-meta">master admin</span>
          </span>
        </a>
      }
      groups={groups}
      root={{ href: platformHref("/"), label: "Master admin" }}
      defaultCollapsed={collapsed}
      actions={
        <>
          <a className="keel-btn keel-btn--quiet" href={appUrl("/")}>
            Open the app
          </a>
          <span className="keel-meta">{session.user.email}</span>
          <SignOutButton />
        </>
      }
    >
      {children}
    </AppShell>
  );
}
