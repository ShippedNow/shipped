import { isOnboarded, listMemberships } from "@shipped/planning";
import { cookies } from "next/headers";
import { AppShell, type ShellGroup } from "@/components/app-shell";
import { OrgProvider } from "@/components/org-context";
import { OrgSwitcher } from "@/components/org-switcher";
import { type FootLink, SideFoot } from "@/components/side-foot";
import { getDb } from "@/lib/db";
import { orgCreation } from "@/lib/onboarding";
import { requireOrg } from "@/lib/org";
import { platformUrl } from "@/lib/platform";
import { SIDEBAR_COOKIE } from "@/lib/sidebar-cookie";
import { stopImpersonatingAction } from "./impersonation";

type Params = Promise<{ org: string }>;

export default async function OrgLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Params;
}) {
  const { session, org, isAdmin, labels, href } = await requireOrg(params);
  const memberships = await listMemberships(getDb(), session.user.id);
  const setupOpen = isAdmin && !isOnboarded(org);
  const impersonatedBy = (session.session as { impersonatedBy?: string | null }).impersonatedBy;
  const platformAdmin = session.user.role === "admin" && !impersonatedBy;
  const groups: ShellGroup[] = [
    {
      label: "Plan",
      // Highest level first: goals, the initiatives toward them, the releases that carry
      // features, then the features themselves.
      links: [
        { href: href("/goals"), label: labels.goals, icon: "goals" },
        { href: href("/initiatives"), label: "Initiatives", icon: "initiatives" },
        { href: href("/releases"), label: "Releases", icon: "releases" },
        { href: href("/features"), label: "Features", icon: "features" },
      ],
    },
  ];
  if (isAdmin)
    groups.push({
      label: "Organization",
      links: [
        { href: href("/admin/users"), label: "Team", icon: "team" },
        { href: href("/admin/product-groups"), label: "Product groups", icon: "product-groups" },
        { href: href("/admin/github"), label: "GitHub", icon: "github" },
        { href: href("/admin/organization"), label: "Settings", icon: "admin" },
      ],
    });
  const footLinks: FootLink[] = [];
  if (setupOpen) footLinks.push({ href: href("/welcome"), label: "Finish setup", icon: "setup" });
  if (platformAdmin) footLinks.push({ href: platformUrl(), label: "Master admin", icon: "admins" });
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";

  return (
    <OrgProvider slug={org.slug}>
      {impersonatedBy && (
        <form action={stopImpersonatingAction} className="app-impersonation" role="status">
          <span>
            Support view: you're signed in as <strong>{session.user.name}</strong> (
            {session.user.email}). Everything you do is recorded as them.
          </span>
          <button className="keel-btn" type="submit">
            Stop
          </button>
        </form>
      )}
      <AppShell
        label="Main"
        head={
          <OrgSwitcher
            current={{ slug: org.slug, name: org.name }}
            orgs={memberships.map((m) => ({ slug: m.slug, name: m.name }))}
            canCreate={(await orgCreation(session.user)).allowed}
          />
        }
        groups={groups}
        root={{ href: href("/"), label: org.name }}
        defaultCollapsed={collapsed}
        foot={<SideFoot links={footLinks} who={session.user.name} />}
      >
        {children}
      </AppShell>
    </OrgProvider>
  );
}
