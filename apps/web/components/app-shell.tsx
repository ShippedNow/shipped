"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SIDEBAR_COOKIE } from "@/lib/sidebar-cookie";
import { NavIcon, type NavIconName } from "./nav-icons";

export type ShellLink = { href: string; label: string; icon: NavIconName };
export type ShellGroup = { label: string; links: ShellLink[] };

const NARROW = "(max-width: 900px)";

function isCurrent(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The app shell from Keel: a collapsible sidebar on the left, a bar with breadcrumbs and the
 * person's actions, and the page. Collapsed, the sidebar is a 64px rail of icons; the choice is
 * kept in a cookie so the server renders it the same way. Below 900px the sidebar is hidden
 * behind a Menu button and opens expanded over the page.
 */
export function AppShell({
  label,
  head,
  groups,
  root,
  actions,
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
  /** Shown at the right of the bar: setup, sign out and the like. */
  actions: React.ReactNode;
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
  const current = groups.flatMap((g) => g.links).find((l) => isCurrent(pathname, l.href));

  return (
    <div className="app-shell" data-menu-open={menuOpen || undefined}>
      <nav
        id="app-sidebar"
        className={rail ? "keel-side is-collapsed" : "keel-side"}
        aria-label={label}
      >
        <div className="keel-side__head">
          {head}
          {!narrow && (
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
                <span aria-current="page">{current.label}</span>
              </>
            ) : (
              <span aria-current="page">{root.label}</span>
            )}
          </nav>
          <div className="app-user">{actions}</div>
        </header>
        <main className="app-main">{children}</main>
      </div>
    </div>
  );
}
