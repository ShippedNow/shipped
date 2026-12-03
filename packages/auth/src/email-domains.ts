import { type Db, type Executor, schema } from "@shipped/db";
import { asc, eq } from "@shipped/db/orm";
import FREE_DOMAINS from "free-email-domains";

// Hosted sign-up is for work addresses: an organization is keyed by its email domain, so a
// gmail.com "organization" would put strangers together. The built-in list (free-email-domains,
// about 35,000 free and disposable providers, checked against DNS daily upstream) is the base;
// platform admins block more or allow one the list gets wrong, in email_domain_rule.
//
// Invitations skip this check: an admin inviting a contractor's gmail address vouches for it.

const BUILT_IN = new Set<string>(FREE_DOMAINS as string[]);
const DOMAIN = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export type DomainRule = typeof schema.emailDomainRule.$inferSelect;

/** The domain of an email address, lower case, or null when there is no usable one. */
export function emailDomain(email: string): string | null {
  const at = email.trim().lastIndexOf("@");
  if (at < 1) return null;
  const domain = email
    .trim()
    .slice(at + 1)
    .toLowerCase();
  return DOMAIN.test(domain) ? domain : null;
}

export function normalizeDomain(input: string): string | null {
  const domain = input.trim().toLowerCase().replace(/^@/, "");
  return DOMAIN.test(domain) ? domain : null;
}

/** On the built-in list of free and disposable providers. Ignores platform admins' rules. */
export function isBuiltInFreeDomain(domain: string): boolean {
  return BUILT_IN.has(domain.toLowerCase());
}

/** Whether a domain counts as a company's, after platform admins' rules. */
export async function isWorkDomain(db: Executor, domain: string): Promise<boolean> {
  const [rule] = await db
    .select({ kind: schema.emailDomainRule.kind })
    .from(schema.emailDomainRule)
    .where(eq(schema.emailDomainRule.domain, domain.toLowerCase()));
  if (rule) return rule.kind === "allow";
  return !isBuiltInFreeDomain(domain);
}

export const WORK_EMAIL_MESSAGE =
  "Use your work email. Shipped sets up one organization per company domain, so personal addresses like Gmail or Outlook can't start one. If your team already uses Shipped, ask an admin to invite you.";

/** Why an address can't be used for self sign-up, or null when it can. */
export async function workEmailProblem(db: Executor, email: string): Promise<string | null> {
  const domain = emailDomain(email);
  if (!domain) return "Enter an email address.";
  return (await isWorkDomain(db, domain)) ? null : WORK_EMAIL_MESSAGE;
}

export async function listDomainRules(db: Db): Promise<DomainRule[]> {
  return db.select().from(schema.emailDomainRule).orderBy(asc(schema.emailDomainRule.domain));
}

export async function setDomainRule(
  db: Db,
  input: { domain: string; kind: "block" | "allow"; note?: string | null; createdById: string },
): Promise<{ ok: true; rule: DomainRule } | { ok: false; message: string }> {
  const domain = normalizeDomain(input.domain);
  if (!domain) return { ok: false, message: "Enter a domain, like example.com." };
  const note = input.note?.trim().slice(0, 200) || null;
  const [rule] = await db
    .insert(schema.emailDomainRule)
    .values({ domain, kind: input.kind, note, createdById: input.createdById })
    .onConflictDoUpdate({
      target: schema.emailDomainRule.domain,
      set: { kind: input.kind, note, createdById: input.createdById, createdAt: new Date() },
    })
    .returning();
  if (!rule) throw new Error("domain rule upsert returned nothing");
  return { ok: true, rule };
}

export async function removeDomainRule(db: Db, domain: string): Promise<DomainRule | null> {
  const [rule] = await db
    .delete(schema.emailDomainRule)
    .where(eq(schema.emailDomainRule.domain, domain.toLowerCase()))
    .returning();
  return rule ?? null;
}
