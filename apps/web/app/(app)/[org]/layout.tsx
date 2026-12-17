import { isOnboarded, listMemberships } from "@shipped/planning";
import { cookies } from "next/headers";
import Link from "next/link";
import { AppShell, type ShellGroup } from "@/components/app-shell";
import { OrgProvider } from "@/components/org-context";
import { OrgSwitcher } from "@/components/org-switcher";
import { SignOutButton } from "@/components/sign-out-button";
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
      links: [
        { href: href("/features"), label: "Features", icon: "features" },
        { href: href("/initiatives"), label: "Initiatives", icon: "initiatives" },
        { href: href("/releases"), label: "Releases", icon: "releases" },
        { href: href("/goals"), label: labels.goals, icon: "goals" },
      ],
    },
  ];
  if (isAdmin)
    groups.push({
      label: "Organization",
      links: [{ href: href("/admin"), label: "Admin", icon: "admin" }],
    });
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
        actions={
          <>
            {setupOpen && (
              <Link className="keel-btn keel-btn--quiet" href={href("/welcome")}>
                Finish setup
              </Link>
            )}
            {platformAdmin && (
              <a className="keel-btn keel-btn--quiet" href={platformUrl()}>
                Master admin
              </a>
            )}
            <span className="keel-meta">{session.user.name}</span>
            <SignOutButton />
          </>
        }
      >
        {children}
      </AppShell>
    </OrgProvider>
  );
}
