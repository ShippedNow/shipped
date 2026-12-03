import { findMembershipBySlug, listMemberships } from "@shipped/planning";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SignOutButton } from "@/components/sign-out-button";
import { getDb } from "@/lib/db";
import { orgHref } from "@/lib/org";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Suspended" };

/** Where members of a suspended organization land. Its data is kept; nothing is shown. */
export default async function SuspendedPage({
  searchParams,
}: {
  searchParams: Promise<{ org?: string }>;
}) {
  const { user } = await requireSession();
  const { org: slug = "" } = await searchParams;
  const found = await findMembershipBySlug(getDb(), slug, user.id);
  if (!found?.organization.suspendedAt) notFound();
  const others = (await listMemberships(getDb(), user.id)).filter((o) => o.slug !== slug);
  return (
    <main className="auth-main">
      <span className="keel-topbar__name">Shipped</span>
      <section className="keel-panel" style={{ width: "100%", maxWidth: 480 }}>
        <h1 className="keel-panel__title">{found.organization.name} is suspended</h1>
        <p>
          The people who run Shipped have suspended this organization, so it can't be opened for
          now. Nothing in it has been deleted.
        </p>
        {found.organization.suspendedReason ? (
          <p className="keel-meta">Reason: {found.organization.suspendedReason}</p>
        ) : null}
        <div className="keel-cluster">
          {others.map((o) => (
            <Link key={o.slug} className="keel-btn keel-btn--quiet" href={orgHref(o.slug)}>
              Go to {o.name}
            </Link>
          ))}
          <SignOutButton />
        </div>
      </section>
    </main>
  );
}
