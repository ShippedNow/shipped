import type { FeatureState } from "../index";

/**
 * The feature state engine. Pure: it takes the evidence already linked to one feature, normalised,
 * and returns the state, progress and a one-sentence reason. Loading evidence from the database and
 * mapping source-specific states (ADO categories, GitHub PR states) into these shapes happens
 * elsewhere.
 *
 * The rules are the PRD's "Feature state" table. `rules.test.ts` is the readable version of them,
 * and the one to sign off. Bump RULE_VERSION whenever a rule changes; computed rows store it.
 */
export const RULE_VERSION = 1;

/** ADO state categories, collapsed. A connector maps each source state into one of these. */
export type WorkItemCategory = "proposed" | "in_progress" | "done" | "removed";

export interface WorkItemEvidence {
  id: string;
  category: WorkItemCategory;
  estimate?: number | null;
  activityAt?: Date | null;
}

export interface DeployableEvidence {
  id: string;
  name: string;
  /** The deployable has a production signal: a pipeline and stage, a release, or an environment. */
  hasProductionSignal: boolean;
  /** A successful production deployment of this deployable contains the PR's landed commit. */
  deployedToProduction: boolean;
}

export interface PullRequestEvidence {
  id: string;
  state: "open" | "merged" | "closed";
  /** The landed commit (after squash or rebase) is on the repo's mainline. */
  landedOnMainline: boolean;
  /** Touches only spec paths. Such PRs are spec work, not code. */
  specOnly: boolean;
  /** Deployables whose path globs this PR touched. */
  deployables: DeployableEvidence[];
  activityAt?: Date | null;
}

export interface SpecEvidence {
  id: string;
  merged: boolean;
  tasksTotal: number;
  tasksChecked: number;
  activityAt?: Date | null;
}

export interface FeatureEvidence {
  workItems: WorkItemEvidence[];
  pullRequests: PullRequestEvidence[];
  specs: SpecEvidence[];
  /** Scope was confirmed at gate G3. */
  scopeConfirmedAtG3?: boolean;
}

export interface StatusOptions {
  /** Weight progress by work item estimate. Items without an estimate weigh 1. */
  weightByEstimate?: boolean;
}

export interface FeatureStatusResult {
  state: FeatureState;
  /** 0 to 1, or null when there are no work items and no spec tasks to measure. */
  progress: number | null;
  lastActivityAt: Date | null;
  reason: string;
  ruleVersion: number;
}

export function computeFeatureStatus(
  evidence: FeatureEvidence,
  options: StatusOptions = {},
): FeatureStatusResult {
  // Removed work items and PRs closed without merging are left out of every rule.
  const workItems = evidence.workItems.filter((w) => w.category !== "removed");
  const prs = evidence.pullRequests.filter((p) => p.state !== "closed");
  const codePrs = prs.filter((p) => !p.specOnly);
  const specs = evidence.specs;

  const base = {
    progress: progressOf(workItems, specs, options),
    lastActivityAt: latest([...workItems, ...prs, ...specs].map((e) => e.activityAt)),
    ruleVersion: RULE_VERSION,
  };
  const result = (state: FeatureState, reason: string): FeatureStatusResult => ({
    ...base,
    state,
    reason,
  });

  const wiDone = workItems.filter((w) => w.category === "done").length;
  const wiActive = workItems.filter((w) => w.category === "in_progress").length;
  const open = codePrs.filter((p) => p.state === "open");
  const merged = codePrs.filter((p) => p.state === "merged");
  const landed = merged.filter((p) => p.landedOnMainline);
  const offMainline = merged.length - landed.length;

  const complete = isComplete(workItems, specs, evidence.scopeConfirmedAtG3 ?? false);
  const allLanded = landed.length > 0 && open.length === 0 && offMainline === 0;

  if (complete && allLanded) {
    const touched = uniqueDeployables(landed);
    const noSignal = touched.filter((d) => !d.hasProductionSignal);
    const notYet = landed.filter((p) =>
      p.deployables.some((d) => d.hasProductionSignal && !d.deployedToProduction),
    );
    const prsLanded = `${count(landed.length, "pull request")} landed on mainline`;

    if (touched.length === 0) {
      return result("merged", `${cap(prsLanded)}; no deployable covers the paths they touched.`);
    }
    if (noSignal.length > 0) {
      return result(
        "merged",
        `${cap(prsLanded)}; ${names(noSignal)} ${noSignal.length === 1 ? "has" : "have"} no production signal, so status stops at Merged.`,
      );
    }
    if (notYet.length > 0) {
      return result(
        "merged",
        `${cap(prsLanded)}; ${count(notYet.length, "is", "are", "pull request")} not yet in production.`,
      );
    }
    return result(
      "shipped",
      `${cap(count(landed.length, "pull request"))} deployed to production (${names(touched)}).`,
    );
  }

  if (wiActive > 0 || wiDone > 0 || open.length > 0 || merged.length > 0) {
    const parts: string[] = [];
    if (workItems.length > 0)
      parts.push(`${wiDone} of ${count(workItems.length, "work item")} done`);
    const prParts: string[] = [];
    if (open.length > 0) prParts.push(`${open.length} open`);
    if (landed.length > 0) prParts.push(`${landed.length} merged`);
    if (prParts.length > 0) {
      parts.push(`${prParts.join(", ")} ${plural(open.length + landed.length, "pull request")}`);
    }
    if (offMainline > 0) {
      parts.push(`${count(offMainline, "merged pull request")} not on mainline`);
    }
    if (complete && merged.length === 0 && open.length === 0) {
      parts.push("no code pull request linked");
    }
    return result("building", `${cap(parts.join("; "))}.`);
  }

  if (specs.some((s) => s.merged)) {
    return result("specified", "Spec merged; no code pull requests yet.");
  }

  if (workItems.length > 0 || specs.length > 0 || prs.length > 0) {
    const what = [
      workItems.length > 0 ? count(workItems.length, "work item") : null,
      specs.length > 0 ? `${count(specs.length, "spec")} in review` : null,
    ].filter(Boolean);
    return result("not_started", `${cap(what.join(" and ") || "Evidence")} linked; none started.`);
  }
  return result("not_started", "No linked evidence.");
}

/**
 * Complete means every spec task is checked, or every linked work item is done with at least one
 * linked, or scope is confirmed at G3.
 */
function isComplete(
  workItems: WorkItemEvidence[],
  specs: SpecEvidence[],
  scopeConfirmedAtG3: boolean,
): boolean {
  if (scopeConfirmedAtG3) return true;
  if (workItems.length > 0 && workItems.every((w) => w.category === "done")) return true;
  const tasks = specs.reduce((n, s) => n + s.tasksTotal, 0);
  return tasks > 0 && specs.every((s) => s.merged && s.tasksChecked >= s.tasksTotal);
}

function progressOf(
  workItems: WorkItemEvidence[],
  specs: SpecEvidence[],
  { weightByEstimate = false }: StatusOptions,
): number | null {
  if (workItems.length > 0) {
    const weight = (w: WorkItemEvidence) =>
      weightByEstimate && w.estimate != null && w.estimate > 0 ? w.estimate : 1;
    const total = workItems.reduce((n, w) => n + weight(w), 0);
    const done = workItems.filter((w) => w.category === "done").reduce((n, w) => n + weight(w), 0);
    return done / total;
  }
  const total = specs.reduce((n, s) => n + s.tasksTotal, 0);
  if (total === 0) return null;
  return specs.reduce((n, s) => n + Math.min(s.tasksChecked, s.tasksTotal), 0) / total;
}

function uniqueDeployables(prs: PullRequestEvidence[]): DeployableEvidence[] {
  const byId = new Map<string, DeployableEvidence>();
  for (const pr of prs) for (const d of pr.deployables) if (!byId.has(d.id)) byId.set(d.id, d);
  return [...byId.values()];
}

function latest(dates: (Date | null | undefined)[]): Date | null {
  let max: Date | null = null;
  for (const d of dates) if (d && (!max || d > max)) max = d;
  return max;
}

function plural(n: number, noun: string): string {
  return n === 1 ? noun : `${noun}s`;
}

/** "1 pull request", "3 pull requests"; or with a verb: "1 pull request is", "2 pull requests are". */
function count(n: number, noun: string): string;
function count(n: number, one: string, many: string, noun: string): string;
function count(n: number, a: string, b?: string, noun?: string): string {
  if (noun === undefined) return `${n} ${plural(n, a)}`;
  return `${n} ${plural(n, noun)} ${n === 1 ? a : b}`;
}

function names(deployables: DeployableEvidence[]): string {
  const list = deployables.map((d) => d.name);
  return list.length <= 2
    ? list.join(" and ")
    : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
