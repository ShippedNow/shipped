"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { LAST_ORG_COOKIE } from "@/lib/org-cookie";

type Org = { slug: string; name: string };

function Mark({ name }: { name: string }) {
  return (
    <span className="app-orgmark" aria-hidden="true">
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/**
 * The organization menu at the top of the sidebar, like Slack's workspace switcher: the current
 * organization, every other one the person belongs to, and a way to create another. With a
 * single organization and no way to create more, it is just the name.
 */
export function OrgSwitcher({
  current,
  orgs,
  canCreate,
}: {
  current: Org;
  orgs: Org[];
  canCreate: boolean;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  // Remember this organization for "/", and close the menu after navigating.
  useEffect(() => {
    // biome-ignore lint/suspicious/noDocumentCookie: a plain preference, read on the server for "/"
    document.cookie = `${LAST_ORG_COOKIE}=${encodeURIComponent(current.slug)}; path=/; max-age=31536000; samesite=lax`;
  }, [current.slug]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: closing on navigation is the point
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);

  if (orgs.length <= 1 && !canCreate)
    return (
      <span className="app-orgswitch__current">
        <Mark name={current.name} />
        <span className="keel-topbar__name">{current.name}</span>
      </span>
    );

  return (
    <details className="app-orgswitch" ref={ref}>
      <summary aria-label={`Organization: ${current.name}. Switch organization`}>
        <span className="app-orgswitch__current">
          <Mark name={current.name} />
          <span className="keel-topbar__name">{current.name}</span>
          <span aria-hidden="true" className="keel-meta">
            ▾
          </span>
        </span>
      </summary>
      <div className="app-orgswitch__menu" role="menu">
        <span className="keel-eyebrow">Organizations</span>
        {orgs.map((o) => (
          <Link
            key={o.slug}
            href={`/${o.slug}`}
            role="menuitem"
            aria-current={o.slug === current.slug ? "true" : undefined}
          >
            <Mark name={o.name} />
            <span>{o.name}</span>
            {o.slug === current.slug && (
              <span className="keel-meta" aria-hidden="true">
                ✓
              </span>
            )}
          </Link>
        ))}
        {canCreate && (
          <Link href="/orgs/new" role="menuitem" className="app-orgswitch__create">
            + Create organization
          </Link>
        )}
      </div>
    </details>
  );
}
