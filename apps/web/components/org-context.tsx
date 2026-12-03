"use client";

import { createContext, useContext } from "react";

// The organization a page belongs to, for client components: forms post its slug as `_org`, and
// links are built under /<slug>.

const OrgContext = createContext<string | null>(null);

export function OrgProvider({ slug, children }: { slug: string; children: React.ReactNode }) {
  return <OrgContext.Provider value={slug}>{children}</OrgContext.Provider>;
}

export function useOrgSlug(): string | null {
  return useContext(OrgContext);
}

/** The hidden field every organization form carries. */
export function OrgField() {
  const slug = useOrgSlug();
  return slug ? <input type="hidden" name="_org" value={slug} /> : null;
}
