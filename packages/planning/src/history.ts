import { schema } from "@shipped/db";
import { and, desc, eq } from "@shipped/db/orm";
import { type AuditEntry, type OrgScope, withOrg } from "./base";

export type HistoryEntry = typeof schema.auditLog.$inferSelect;

/** The audit trail for one planning item, newest first (PLN-1 "with history"). */
export async function getHistory(
  scope: OrgScope,
  subjectType: AuditEntry["subjectType"],
  subjectId: string,
  limit = 50,
): Promise<HistoryEntry[]> {
  return withOrg(scope, async (db) => {
    const a = schema.auditLog;
    return db
      .select()
      .from(a)
      .where(and(eq(a.subjectType, subjectType), eq(a.subjectId, subjectId)))
      .orderBy(desc(a.at), desc(a.id))
      .limit(limit);
  });
}
