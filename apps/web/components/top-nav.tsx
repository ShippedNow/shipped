"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function TopNav({
  links,
  className = "keel-nav",
  label = "Main",
}: {
  links: { href: string; label: string }[];
  className?: string;
  label?: string;
}) {
  const pathname = usePathname();
  return (
    <nav className={className} aria-label={label}>
      {links.map((link) => {
        const current = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
        return (
          <Link key={link.href} href={link.href} aria-current={current ? "page" : undefined}>
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
