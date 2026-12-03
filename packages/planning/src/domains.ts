import { asSystem, type Executor, schema } from "@shipped/db";
import { and, eq } from "@shipped/db/orm";
import { audit, type Organization } from "./base";
import { domainJoinOpen } from "./organization";

// Hosted organizations are keyed by email domain. The first person from acme.com creates Acme
// and is its admin; everyone after joins it on their own once their email is confirmed, unless
// Acme's admins turned that off, or removed them before (then only an invitation brings them back).

/** The organization that owns an email domain, if any. Crosses organizations on purpose. */
export async function findOrganizationByDomain(
  db: Executor,
  domain: string,
): Promise<Organization | null> {
  const [org] = await asSystem(db, (tx) =>
    tx.select().from(schema.organization).where(eq(schema.organization.domain, domain)),
  );
  return org ?? null;
}

export type DomainJoin =
  /** No organization owns the domain yet: this person may create it. */
  | { status: "unclaimed" }
  | { status: "joined" | "already_member"; organization: Organization }
  | { status: "closed" | "suspended" | "removed"; organization: Organization };

/**
 * Joins a person to the organization that owns their email domain, when its admins allow it.
 * Call only with a confirmed address on a work domain.
 */
export async function joinByDomain(
  db: Executor,
  input: { userId: string; name: string; domain: string },
): Promise<DomainJoin> {
  return asSystem(db, async (tx) => {
    const [org] = await tx
      .select()
      .from(schema.organization)
      .where(eq(schema.organization.domain, input.domain));
    if (!org) return { status: "unclaimed" } as const;
    const [existing] = await tx
      .select({ id: schema.member.id })
      .from(schema.member)
      .where(and(eq(schema.member.organizationId, org.id), eq(schema.member.userId, input.userId)));
    if (existing) return { status: "already_member", organization: org } as const;
    if (org.suspendedAt) return { status: "suspended", organization: org } as const;
    if (!domainJoinOpen(org)) return { status: "closed", organization: org } as const;
    // An admin removed them once: joining again on their own would undo that.
    const [removed] = await tx
      .select({ id: schema.auditLog.id })
      .from(schema.auditLog)
      .where(
        and(
          eq(schema.auditLog.organizationId, org.id),
          eq(schema.auditLog.subjectType, "member"),
          eq(schema.auditLog.subjectId, input.userId),
          eq(schema.auditLog.action, "unlink"),
        ),
      )
      .limit(1);
    if (removed) return { status: "removed", organization: org } as const;
    const inserted = await tx
      .insert(schema.member)
      .values({ organizationId: org.id, userId: input.userId, role: "member" })
      .onConflictDoNothing()
      .returning({ id: schema.member.id });
    if (inserted.length === 0) return { status: "already_member", organization: org } as const;
    await audit(
      tx,
      { actor: { userId: input.userId, name: input.name, role: "member" }, client: "web" },
      {
        organizationId: org.id,
        action: "link",
        subjectType: "member",
        subjectId: input.userId,
        after: { role: "member", via: "email_domain" },
      },
    );
    return { status: "joined", organization: org } as const;
  });
}
