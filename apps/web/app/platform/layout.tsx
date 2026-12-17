import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AppShell, type SideGroup } from "@/components/app-shell";
import { SideFoot } from "@/components/side-foot";
import { appUrl } from "@/lib/auth";
import { platformHref, requirePlatformAdmin } from "@/lib/platform";
import { isCollapsed, SIDEBAR_COOKIE } from "@/lib/sidebar";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "Master admin", template: "%s · Master admin" },
};

/** The master admin area: every organization and login on this Shipped, for the people who run it. */
export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const { session } = await requirePlatformAdmin();
  const groups: SideGroup[] = [
    {
      label: "Customers",
      links: [
        { href: platformHref("/orgs"), label: "Organizations", icon: "orgs" },
        { href: platformHref("/users"), label: "Users", icon: "users" },
        { href: platformHref("/domains"), label: "Email domains", icon: "domains" },
        { href: platformHref("/activity"), label: "Activity", icon: "activity" },
      ],
    },
    {
      label: "This Shipped",
      links: [
        { href: platformHref("/admins"), label: "Master admins", icon: "shield" },
        { href: platformHref("/instance"), label: "Instance", icon: "instance" },
      ],
    },
  ];
  return (
    <AppShell
      label="Master admin"
      home={{ label: "Master admin", href: platformHref("/") }}
      head={
        <a className="app-side__brand" href={platformHref("/")} title="Master admin">
          <span className="app-orgmark" aria-hidden="true">
            S
          </span>
          <span className="keel-topbar__name">Shipped</span>
        </a>
      }
      groups={groups}
      foot={
        <SideFoot
          links={[{ href: appUrl("/"), label: "Open the app", icon: "app" }]}
          who={session.user.email}
        />
      }
      initialCollapsed={isCollapsed((await cookies()).get(SIDEBAR_COOKIE)?.value)}
    >
      {children}
    </AppShell>
  );
}
