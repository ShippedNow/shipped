/** Feature states, in order. A feature's state is computed from evidence, never typed in. */
export const FEATURE_STATES = [
  "not_started",
  "specified",
  "building",
  "merged",
  "shipped",
] as const;
export type FeatureState = (typeof FEATURE_STATES)[number];

export const FEATURE_STATE_LABELS: Record<FeatureState, string> = {
  not_started: "Not started",
  specified: "Specified",
  building: "Building",
  merged: "Merged",
  shipped: "Shipped",
};

export const FLAGS = ["stalled", "late", "drifting", "scope_growth", "unlinked"] as const;
export type Flag = (typeof FLAGS)[number];

export const FLAG_LABELS: Record<Flag, string> = {
  stalled: "Stalled",
  late: "Late",
  drifting: "Drifting",
  scope_growth: "Scope growth",
  unlinked: "Unlinked",
};

/** How many of the four progress segments (specified, building, merged, shipped) are filled. */
export function progressSegments(state: FeatureState): number {
  return FEATURE_STATES.indexOf(state);
}

/** Kinds of evidence a connector reads. */
export const EVIDENCE_KINDS = [
  "work_item",
  "pull_request",
  "spec",
  "deployment",
  "pipeline_run",
] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/** How two evidence items relate. */
export const EDGE_KINDS = ["implements", "child_of", "deploys", "contains", "reverts"] as const;
export type EdgeKind = (typeof EDGE_KINDS)[number];

export * from "./status/engine";
