import { isOnboarded, listMemberships } from "@shipped/planning";
import Link from "next/link";
import { OrgProvider } from "@/components/org-context";
import { OrgSwitcher } from "@/components/org-switcher";
import { SignOutButton } from "@/components/sign-out-button";
import { TopNav } from "@/components/top-nav";
import { getDb } from "@/lib/db";
import { orgCreation } from "@/lib/onboarding";
import { requireOrg } from "@/lib/org";
import { platformUrl } from "@/lib/platform";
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
  const links = [
    { href: href("/features"), label: "Features" },
    { href: href("/initiatives"), label: "Initiatives" },
    { href: href("/releases"), label: "Releases" },
    { href: href("/goals"), label: labels.goals },
  ];
  if (isAdmin) links.push({ href: href("/admin"), label: "Admin" });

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
      <header className="keel-topbar">
        <OrgSwitcher
          current={{ slug: org.slug, name: org.name }}
          orgs={memberships.map((m) => ({ slug: m.slug, name: m.name }))}
          canCreate={(await orgCreation(session.user)).allowed}
        />
        <TopNav links={links} />
        <div className="app-user">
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
        </div>
      </header>
      <main className="app-main">{children}</main>
    </OrgProvider>
  );
}
