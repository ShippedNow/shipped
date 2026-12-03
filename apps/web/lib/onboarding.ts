import { emailDomain, isWorkDomain, type Session } from "@shipped/auth";
import { findOrganizationByDomain, type Organization } from "@shipped/planning";
import { getDb } from "./db";
import { mode } from "./mode";

// Who may create an organization, and which email domain it claims.
//
// Self-hosted: platform admins only, with no domain.
// Hosted: one organization per company domain. Someone with a confirmed work address whose
// domain has no organization yet creates it and becomes its admin. If the domain is taken, they
// join that one instead (or need an invitation). Personal addresses (people invited from gmail)
// can't create one. Platform admins can always create one; it claims their domain if free.

export type OrgCreation =
  | { allowed: true; domain: string | null }
  | {
      allowed: false;
      reason: "self_hosted" | "personal" | "taken" | "unverified";
      organization?: Organization;
      domain?: string | null;
    };

export async function orgCreation(user: Session["user"]): Promise<OrgCreation> {
  const platformAdmin = user.role === "admin";
  if (mode() !== "hosted")
    return platformAdmin
      ? { allowed: true, domain: null }
      : { allowed: false, reason: "self_hosted" };
  const domain = emailDomain(user.email);
  const db = getDb();
  const work = domain ? await isWorkDomain(db, domain) : false;
  const owner = work && domain ? await findOrganizationByDomain(db, domain) : null;
  if (platformAdmin) return { allowed: true, domain: work && !owner ? domain : null };
  if (!user.emailVerified) return { allowed: false, reason: "unverified", domain };
  if (!work || !domain) return { allowed: false, reason: "personal", domain };
  if (owner) return { allowed: false, reason: "taken", organization: owner, domain };
  return { allowed: true, domain };
}
