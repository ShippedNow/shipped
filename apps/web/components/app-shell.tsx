"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { SIDEBAR_COOKIE } from "@/lib/sidebar-cookie";
import { NavIcon, type NavIconName } from "./nav-icons";

export type ShellLink = { href: string; label: string; icon: NavIconName };
export type ShellGroup = { label: string; links: ShellLink[] };

const NARROW = "(max-width: 900px)";

function isCurrent(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Words for path segments below a section, such as /features/new. Others show as written. */
const SEGMENT_LABELS: Record<string, string> = { new: "New" };

/** Breadcrumbs for the path below the current section, such as a feature key. */
function crumbsBelow(pathname: string, base: string): { href: string; label: string }[] {
  let href = base;
  return pathname
    .slice(base.length)
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      href += `/${segment}`;
      const words = decodeURIComponent(segment);
      return { href, label: SEGMENT_LABELS[words] ?? words };
    });
}

/**
 * The app shell from Keel: a collapsible sidebar on the left (with the person's links and Sign
 * out at its foot), breadcrumbs above the page, and the page. Collapsed, the sidebar is a 64px rail of icons; the choice is
 * kept in a cookie so the server renders it the same way. Below 900px the sidebar is hidden
 * behind a Menu button and opens expanded over the page.
 */
export function AppShell({
  label,
  head,
  groups,
  root,
  foot,
  defaultCollapsed,
  children,
}: {
  /** Names the sidebar for screen readers, like "Main" or "Master admin". */
  label: string;
  /** Top of the sidebar: the organization switcher, or the product name. */
  head: React.ReactNode;
  groups: ShellGroup[];
  /** First breadcrumb: the organization, or the admin area. */
  root: { href: string; label: string };
  /** Foot of the sidebar: setup, master admin, who is signed in, Sign out. */
  foot: React.ReactNode;
  defaultCollapsed: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [narrow, setNarrow] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const query = window.matchMedia(NARROW);
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // Close the menu after navigating.
  // biome-ignore lint/correctness/useExhaustiveDependencies: closing on navigation is the point
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    // biome-ignore lint/suspicious/noDocumentCookie: a plain preference, read on the server
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  }

  const rail = collapsed && !narrow;
  // The longest matching link wins, so /acme/admin/users marks Team rather than a shorter prefix.
  const current = groups
    .flatMap((g) => g.links)
    .filter((l) => isCurrent(pathname, l.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const below = current ? crumbsBelow(pathname, current.href) : [];

  return (
    <div className="app-shell" data-menu-open={menuOpen || undefined}>
      <nav
        id="app-sidebar"
        className={rail ? "keel-side is-collapsed" : "keel-side"}
        aria-label={label}
      >
        <div className="keel-side__head">
          {head}
          {narrow ? (
            <button
              type="button"
              className="keel-side__toggle"
              aria-label="Close menu"
              title="Close menu"
              onClick={() => setMenuOpen(false)}
            >
              <NavIcon name="close" />
            </button>
          ) : (
            <button
              type="button"
              className="keel-side__toggle"
              aria-expanded={!collapsed}
              aria-controls="app-sidebar"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={toggle}
            >
              <NavIcon name={collapsed ? "expand" : "collapse"} />
            </button>
          )}
        </div>
        {groups.map((group) => (
          <div key={group.label} className="keel-side__group">
            <span className="keel-eyebrow">{group.label}</span>
            {group.links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                title={rail ? link.label : undefined}
                aria-current={link === current ? "page" : undefined}
              >
                <NavIcon name={link.icon} />
                <span className="keel-side__label">{link.label}</span>
              </Link>
            ))}
          </div>
        ))}
        <div className="keel-side__foot">{foot}</div>
      </nav>
      {menuOpen && (
        <button
          type="button"
          className="app-shell__scrim"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <div className="app-shell__body">
        <header className="app-shell__bar">
          <button
            type="button"
            className="keel-side__toggle app-shell__menu"
            aria-expanded={menuOpen}
            aria-controls="app-sidebar"
            aria-label="Menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <NavIcon name="menu" />
          </button>
          <nav className="keel-crumbs" aria-label="Breadcrumb">
            {current ? (
              <>
                <Link href={root.href}>{root.label}</Link>
                <span aria-hidden="true">/</span>
                {below.length === 0 ? (
                  <span aria-current="page">{current.label}</span>
                ) : (
                  <Link href={current.href}>{current.label}</Link>
                )}
                {below.map((crumb, i) => (
                  <Fragment key={crumb.href}>
                    <span aria-hidden="true">/</span>
                    {i === below.length - 1 ? (
                      <span aria-current="page">{crumb.label}</span>
                    ) : (
                      <Link href={crumb.href}>{crumb.label}</Link>
                    )}
                  </Fragment>
                ))}
              </>
            ) : (
              <span aria-current="page">{root.label}</span>
            )}
          </nav>
        </header>
        <main className="app-main">{children}</main>
      </div>
    </div>
  );
}
