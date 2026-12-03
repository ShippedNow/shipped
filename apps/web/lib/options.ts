import {
  listGoals,
  listInitiatives,
  listPeople,
  listProductGroups,
  listReleases,
  type OrgScope,
} from "@shipped/planning";
import type { Option } from "@/components/forms";

// Choices for planning forms. Only active items are offered; a field already pointing at an
// archived item keeps it (passed in as `keep`) so saving the form does not silently clear it.
// Every list is the scope's organization only.

function withKept(options: Option[], keep?: { value: string | null | undefined; label: string }) {
  if (!keep?.value || options.some((o) => o.value === keep.value)) return options;
  return [...options, { value: keep.value, label: `${keep.label} (archived)` }];
}

export async function groupOptions(
  scope: OrgScope,
  keep?: { value: string | null | undefined; label: string },
) {
  const groups = await listProductGroups(scope);
  return withKept(
    groups.map((g) => ({ value: g.id, label: `${g.key} · ${g.name}` })),
    keep,
  );
}

export async function initiativeOptions(
  scope: OrgScope,
  keep?: {
    value: string | null | undefined;
    label: string;
  },
) {
  const rows = await listInitiatives(scope);
  return withKept(
    rows.map((i) => ({ value: i.id, label: `${i.key} · ${i.title}` })),
    keep,
  );
}

export async function releaseOptions(
  scope: OrgScope,
  keep?: { value: string | null | undefined; label: string },
) {
  const rows = await listReleases(scope);
  return withKept(
    rows.map((r) => ({ value: r.id, label: `${r.productGroupKey} · ${r.name}` })),
    keep,
  );
}

/** Active goals, plus any archived ones listed in `keep` (already linked, so not dropped on save). */
export async function goalOptions(
  scope: OrgScope,
  options: { exclude?: string; keep?: (string | null)[] } = {},
) {
  const rows = await listGoals(scope, { includeArchived: true });
  return rows
    .filter((g) => g.id !== options.exclude && (!g.archivedAt || options.keep?.includes(g.id)))
    .map((g) => ({
      value: g.id,
      label: `${g.title}${g.productGroupKey ? ` (${g.productGroupKey})` : " (company)"}${g.timeFrame ? ` · ${g.timeFrame}` : ""}${g.archivedAt ? " (archived)" : ""}`,
    }));
}

export async function peopleOptions(scope: OrgScope) {
  const people = await listPeople(scope);
  return people.map((p) => ({ value: p.id, label: p.name }));
}

// Create pages take their starting point from the query string (?initiative=SHP-I3). These read
// it defensively: a bad or stale value just leaves the field empty.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** One query value, trimmed, or undefined. */
export function param(value: string | string[] | undefined): string | undefined {
  const v = (Array.isArray(value) ? value[0] : value)?.trim();
  return v ? v : undefined;
}

/** A query value that is a uuid, or undefined, so it can be passed to a lookup by id. */
export function idParam(value: string | string[] | undefined): string | undefined {
  const v = param(value);
  return v && UUID.test(v) ? v : undefined;
}
