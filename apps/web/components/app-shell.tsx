"use client";

import { type Crumb, Crumbs } from "@shipped/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SIDEBAR_COOKIE } from "@/lib/sidebar";
import { Icon, type IconName } from "./icons";

export type SideLink = { href: string; label: string; icon: IconName; count?: number };
export type SideGroup = { label: string; links: SideLink[] };

function isCurrent(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Words for path segments under a section, such as /features/new. Anything else shows as is. */
const SEGMENT_LABELS: Record<string, string> = { new: "New" };

/**
 * Breadcrumbs from the address: the home crumb, the section the sidebar marks as current, then
 * any segments below it, such as a feature key.
 */
function crumbsFor(pathname: string, home: Crumb & { href: string }, groups: SideGroup[]): Crumb[] {
  const links = groups.flatMap((g) => g.links);
  const section = links
    .filter((l) => isCurrent(l.href, pathname))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (!section) return [{ label: home.label }];
  const rest = pathname
    .slice(section.href.length)
    .split("/")
    .filter(Boolean)
    .map((s) => decodeURIComponent(s));
  const items: Crumb[] = [home, { label: section.label, href: section.href }];
  let href = section.href;
  for (const segment of rest) {
    href += `/${encodeURIComponent(segment)}`;
    items.push({ label: SEGMENT_LABELS[segment] ?? segment, href });
  }
  return items;
}

/**
 * Shipped's app shell: a collapsible sidebar on the left and the page beside it, headed by
 * breadcrumbs. Collapsed, the sidebar is a 64px rail of icons. Below 900px it hides behind a
 * Menu button and opens expanded over the page.
 */
export function AppShell({
  label,
  home,
  head,
  groups,
  foot,
  banner,
  initialCollapsed,
  children,
}: {
  /** The navigation's accessible name: "Main", or "Master admin". */
  label: string;
  /** The first breadcrumb: the organization, or the master admin area. */
  home: Crumb & { href: string };
  /** The top of the sidebar, beside the collapse button: the organization switcher. */
  head: React.ReactNode;
  groups: SideGroup[];
  /** The foot of the sidebar: the signed-in person and their links. */
  foot: React.ReactNode;
  /** Shown across the top of the page, such as the support-view banner. */
  banner?: React.ReactNode;
  initialCollapsed: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [open, setOpen] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: closing on navigation is the point
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    // biome-ignore lint/suspicious/noDocumentCookie: a plain preference, read on the server
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  }

  // Opened over the page on a narrow screen, the sidebar is always expanded.
  const railed = collapsed && !open;
  const sideClass = ["keel-side", "app-side", railed && "is-collapsed", open && "is-open"]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="app-shell">
      <nav id="app-side" className={sideClass} aria-label={label}>
        <div className="keel-side__head">
          {head}
          <button
            type="button"
            className="keel-side__toggle app-side__collapse"
            aria-expanded={!collapsed}
            aria-controls="app-side"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggle}
          >
            <Icon name={collapsed ? "chevron-right" : "chevron-left"} />
          </button>
          <button
            type="button"
            className="keel-side__toggle app-side__close"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          >
            <Icon name="close" />
          </button>
        </div>
        {groups.map((group) => (
          <div key={group.label} className="keel-side__group">
            <span className="keel-eyebrow">{group.label}</span>
            {group.links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="keel-side__item"
                title={link.label}
                aria-current={isCurrent(link.href, pathname) ? "page" : undefined}
              >
                <Icon name={link.icon} />
                <span className="keel-side__label">{link.label}</span>
                {link.count != null && link.count > 0 && (
                  <span className="keel-side__count">{link.count}</span>
                )}
              </Link>
            ))}
          </div>
        ))}
        <div className="keel-side__foot">{foot}</div>
      </nav>
      {open && (
        <button
          type="button"
          className="app-side__backdrop"
          aria-label="Close menu"
          tabIndex={-1}
          onClick={() => setOpen(false)}
        />
      )}
      <div className="app-shell__body">
        {banner}
        <div className="app-shell__crumbs">
          <button
            type="button"
            className="keel-btn keel-btn--quiet app-menu-button"
            aria-expanded={open}
            aria-controls="app-side"
            onClick={() => setOpen(true)}
          >
            <Icon name="menu" />
            Menu
          </button>
          <Crumbs items={crumbsFor(pathname, home, groups)} />
        </div>
        <main className="app-main">{children}</main>
      </div>
    </div>
  );
}
