import type { Session } from "@shipped/auth";
import {
  findMembershipBySlug,
  type Labels,
  labelsFor,
  type Organization,
  type PlanningContext,
} from "@shipped/planning";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "./db";
import { requireSession } from "./session";

// Every page under /[org] and every action posted from one goes through here: it checks that the
// signed-in person belongs to the organization in the URL and builds the planning context.
// Someone who is not a member gets a plain 404, so URLs do not reveal which organizations exist.

export { LAST_ORG_COOKIE } from "./org-cookie";

export type OrgPage = {
  session: Session;
  org: Organization;
  role: "admin" | "member";
  isAdmin: boolean;
  labels: Labels;
  ctx: PlanningContext;
  /** A path inside this organization: href("/features") is "/acme/features". */
  href: (path: string) => string;
};

export function orgHref(slug: string, path = ""): string {
  if (!path || path === "/") return `/${slug}`;
  return `/${slug}${path.startsWith("/") ? path : `/${path}`}`;
}

async function load(slug: string): Promise<OrgPage | null> {
  const session = await requireSession();
  const found = await findMembershipBySlug(getDb(), slug, session.user.id);
  if (!found) return null;
  const { organization: org, role } = found;
  return {
    session,
    org,
    role,
    isAdmin: role === "admin",
    labels: labelsFor(org),
    ctx: {
      db: getDb(),
      organizationId: org.id,
      client: "web",
      actor: { userId: session.user.id, name: session.user.name, role },
    },
    href: (path: string) => orgHref(org.slug, path),
  };
}

/** Cached per request, so a layout and its page share one lookup. */
const loadCached = cache(load);

/**
 * For pages and layouts under /[org]. Not a member, or no such organization: 404. Suspended by
 * a platform admin: a page saying so.
 */
export async function requireOrg(params: Promise<{ org: string }> | { org: string }) {
  const { org: slug } = await params;
  const page = await loadCached(decodeURIComponent(slug));
  if (!page) notFound();
  if (page.org.suspendedAt) redirect(`/orgs/suspended?org=${encodeURIComponent(page.org.slug)}`);
  return page;
}

/** For admin pages: members who are not admins go back to the organization's home. */
export async function requireOrgAdmin(params: Promise<{ org: string }> | { org: string }) {
  const page = await requireOrg(params);
  if (!page.isAdmin) redirect(page.href("/"));
  return page;
}

/**
 * For server actions. Forms posted from an organization page carry its slug in the hidden `_org`
 * field (ActionForm adds it); the membership is checked again here, never trusted from the form.
 */
export async function orgFromForm(form: FormData): Promise<OrgPage> {
  const slug = String(form.get("_org") ?? "");
  const page = slug ? await loadCached(slug) : null;
  if (!page) throw new Error("This form is not inside an organization you belong to.");
  if (page.org.suspendedAt) throw new Error("This organization is suspended.");
  return page;
}
