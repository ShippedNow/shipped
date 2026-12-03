import type { HistoryEntry } from "@shipped/planning";

const LABELS: Record<string, string> = {
  title: "title",
  name: "name",
  key: "key",
  problem: "problem",
  description: "description",
  productGroupId: "product group",
  leadGroupId: "lead group",
  initiativeId: "initiative",
  releaseId: "release",
  parentGoalId: "parent goal",
  ownerId: "owner",
  targetDate: "target date",
  targetStart: "target start",
  targetEnd: "target end",
  timeFrame: "time frame",
  goalIds: "goals",
  featureKeyPrefix: "key prefix",
  archivedAt: "archived",
};

const DIRECTION: Record<string, string> = {
  blocks: "blocks",
  blocked_by: "is blocked by",
  relates: "relates to",
};

function describe(e: HistoryEntry): string {
  const after = e.after ?? {};
  const before = e.before ?? {};
  switch (e.action) {
    case "create":
      return "created it";
    case "archive":
      return "archived it";
    case "restore":
      return "restored it";
    case "link":
      return `added a dependency: ${DIRECTION[String(after.direction)] ?? "relates to"} ${after.other}`;
    case "unlink":
      return `removed a dependency: ${DIRECTION[String(before.direction)] ?? "relates to"} ${before.other}`;
    default: {
      const fields = Object.keys(after).map((k) => LABELS[k] ?? k);
      if ("title" in after && fields.length === 1) return `renamed it from "${before.title}"`;
      return `changed ${fields.join(", ")}`;
    }
  }
}

function when(d: Date): string {
  return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export function History({ entries }: { entries: HistoryEntry[] }) {
  if (entries.length === 0) return <p>No changes recorded.</p>;
  return (
    <ul className="app-history">
      {entries.map((e) => (
        <li key={e.id}>
          <span>
            <strong>{e.actorName ?? "Someone"}</strong> {describe(e)}
          </span>
          <span className="keel-meta">
            {when(e.at)}
            {e.client !== "web" ? ` · via ${e.client.toUpperCase()}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}
