import { isOnboarded, listMemberships } from "@shipped/planning";
import Link from "next/link";
import { OrgProvider } from "@/components/org-context";
import { OrgSwitcher } from "@/components/org-switcher";
import { SignOutButton } from "@/components/sign-out-button";
import { TopNav } from "@/components/top-nav";
import { getDb } from "@/lib/db";
import { canCreateOrganization } from "@/lib/mode";
import { requireOrg } from "@/lib/org";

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
  const links = [
    { href: href("/features"), label: "Features" },
    { href: href("/initiatives"), label: "Initiatives" },
    { href: href("/releases"), label: "Releases" },
    { href: href("/goals"), label: labels.goals },
  ];
  if (isAdmin) links.push({ href: href("/admin"), label: "Admin" });

  return (
    <OrgProvider slug={org.slug}>
      <header className="keel-topbar">
        <OrgSwitcher
          current={{ slug: org.slug, name: org.name }}
          orgs={memberships.map((m) => ({ slug: m.slug, name: m.name }))}
          canCreate={canCreateOrganization(session.user)}
        />
        <TopNav links={links} />
        <div className="app-user">
          {setupOpen && (
            <Link className="keel-btn keel-btn--quiet" href={href("/welcome")}>
              Finish setup
            </Link>
          )}
          <span className="keel-meta">{session.user.name}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="app-main">{children}</main>
    </OrgProvider>
  );
}
