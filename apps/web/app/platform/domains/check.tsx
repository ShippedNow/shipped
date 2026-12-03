import { isBuiltInFreeDomain, isWorkDomain, normalizeDomain } from "@shipped/auth";
import { findOrganizationByDomain } from "@shipped/planning";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { platformHref } from "@/lib/platform";

/** Answers "could someone at this domain sign up?" for one domain. */
export async function DomainCheck({ domain: raw }: { domain?: string }) {
  const domain = raw ? normalizeDomain(raw) : null;
  let answer: React.ReactNode = null;
  if (raw && !domain) answer = <p className="keel-alert">That isn't a domain.</p>;
  if (domain) {
    const db = getDb();
    const [work, org] = await Promise.all([
      isWorkDomain(db, domain),
      findOrganizationByDomain(db, domain),
    ]);
    const listed = isBuiltInFreeDomain(domain);
    answer = (
      <p role="status">
        <strong>{domain}</strong> {work ? "counts as a work domain" : "is refused at sign-up"}
        {listed ? " (on the built-in list" : " (not on the built-in list"}
        {work === listed ? ", changed by your rule)" : ")"}.{" "}
        {org ? (
          <>
            Owned by <Link href={platformHref(`/orgs/${org.id}`)}>{org.name}</Link>.
          </>
        ) : work ? (
          "No organization owns it yet."
        ) : null}
      </p>
    );
  }
  return (
    <section className="keel-stack">
      <search>
        <form className="platform-search">
          <input
            className="keel-input"
            name="check"
            defaultValue={raw}
            placeholder="Check a domain, like gmail.com"
            aria-label="Check a domain"
          />
          <button className="keel-btn" type="submit">
            Check
          </button>
        </form>
      </search>
      {answer}
    </section>
  );
}
