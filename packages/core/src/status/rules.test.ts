/**
 * The feature state rule table. This file is the spec: each row is one rule, the evidence it
 * applies to, and the state and reason the engine must produce. Change a row here first, then the
 * engine, then bump RULE_VERSION.
 *
 * Source: PRD, "Linking and status rules → Feature state".
 * Rows marked "Interpretation" settle something the PRD leaves open; they need sign-off (#8).
 */
import { describe, expect, test } from "vitest";
import type { FeatureState } from "../index";
import {
  computeFeatureStatus,
  type DeployableEvidence,
  type FeatureEvidence,
  type PullRequestEvidence,
  type SpecEvidence,
  type WorkItemCategory,
  type WorkItemEvidence,
} from "./engine";

// ---- builders, so each row reads as a sentence ----
let n = 0;
const nextId = () => `e${++n}`;

const wi = (category: WorkItemCategory, estimate?: number): WorkItemEvidence => ({
  id: nextId(),
  category,
  estimate,
});
const spec = (merged: boolean, tasks: [checked: number, total: number] = [0, 0]): SpecEvidence => ({
  id: nextId(),
  merged,
  tasksChecked: tasks[0],
  tasksTotal: tasks[1],
});
const web = (deployed: boolean): DeployableEvidence => ({
  id: "web",
  name: "web",
  hasProductionSignal: true,
  deployedToProduction: deployed,
});
const worker = (deployed: boolean): DeployableEvidence => ({
  id: "worker",
  name: "worker",
  hasProductionSignal: true,
  deployedToProduction: deployed,
});
const noSignal: DeployableEvidence = {
  id: "docs",
  name: "docs-site",
  hasProductionSignal: false,
  deployedToProduction: false,
};
const pr = (
  state: PullRequestEvidence["state"],
  opts: { offMainline?: boolean; specOnly?: boolean; deploys?: DeployableEvidence[] } = {},
): PullRequestEvidence => ({
  id: nextId(),
  state,
  landedOnMainline: state === "merged" && !opts.offMainline,
  specOnly: opts.specOnly ?? false,
  deployables: opts.deploys ?? [],
});
const evidence = (e: Partial<FeatureEvidence>): FeatureEvidence => ({
  workItems: [],
  pullRequests: [],
  specs: [],
  ...e,
});

interface Row {
  rule: string;
  given: FeatureEvidence;
  state: FeatureState;
  reason: string;
}

// ---- the table ----
const RULES: Row[] = [
  // Not started: no linked evidence.
  {
    rule: "Nothing linked",
    given: evidence({}),
    state: "not_started",
    reason: "No linked evidence.",
  },
  {
    rule: "Interpretation: work items linked but none started still counts as Not started",
    given: evidence({ workItems: [wi("proposed"), wi("proposed")] }),
    state: "not_started",
    reason: "2 work items linked; none started.",
  },
  {
    rule: "A spec that is not merged yet is not Specified",
    given: evidence({ specs: [spec(false)] }),
    state: "not_started",
    reason: "1 spec in review linked; none started.",
  },

  // Specified: a linked spec is merged, and no code PR is open or merged.
  {
    rule: "Merged spec, no pull requests",
    given: evidence({ specs: [spec(true, [0, 4])] }),
    state: "specified",
    reason: "Spec merged; no code pull requests yet.",
  },
  {
    rule: "PRs that touch only spec paths do not move a feature past Specified",
    given: evidence({ specs: [spec(true)], pullRequests: [pr("open", { specOnly: true })] }),
    state: "specified",
    reason: "Spec merged; no code pull requests yet.",
  },

  // Building: work in progress or a code PR open or merged, and not yet Merged.
  {
    rule: "A work item in progress",
    given: evidence({ workItems: [wi("in_progress"), wi("proposed")] }),
    state: "building",
    reason: "0 of 2 work items done.",
  },
  {
    rule: "An open code PR, even with a merged spec",
    given: evidence({ specs: [spec(true)], pullRequests: [pr("open")] }),
    state: "building",
    reason: "1 open pull request.",
  },
  {
    rule: "Some work items done, others not",
    given: evidence({ workItems: [wi("done"), wi("proposed")], pullRequests: [pr("merged")] }),
    state: "building",
    reason: "1 of 2 work items done; 1 merged pull request.",
  },
  {
    rule: "All work done, but a PR is still open",
    given: evidence({
      workItems: [wi("done"), wi("done")],
      pullRequests: [pr("merged"), pr("open")],
    }),
    state: "building",
    reason: "2 of 2 work items done; 1 open, 1 merged pull requests.",
  },
  {
    rule: "Merges off mainline count as Building",
    given: evidence({
      workItems: [wi("done")],
      pullRequests: [pr("merged", { offMainline: true })],
    }),
    state: "building",
    reason: "1 of 1 work item done; 1 merged pull request not on mainline.",
  },
  {
    rule: "Interpretation: complete, but no code PR linked, stays Building",
    given: evidence({ workItems: [wi("done"), wi("done")] }),
    state: "building",
    reason: "2 of 2 work items done; no code pull request linked.",
  },

  // Removed work is ignored.
  {
    rule: "Removed work items and PRs closed without merging are ignored",
    given: evidence({
      workItems: [wi("done"), wi("removed")],
      pullRequests: [pr("merged", { deploys: [web(false)] }), pr("closed")],
    }),
    state: "merged",
    reason: "1 pull request landed on mainline; 1 pull request is not yet in production.",
  },

  // Merged: complete, and every linked code PR has landed on mainline.
  {
    rule: "Complete by work items: every linked work item done",
    given: evidence({
      workItems: [wi("done"), wi("done")],
      pullRequests: [pr("merged", { deploys: [web(false)] })],
    }),
    state: "merged",
    reason: "1 pull request landed on mainline; 1 pull request is not yet in production.",
  },
  {
    rule: "Complete by spec: every task checked",
    given: evidence({
      specs: [spec(true, [5, 5])],
      pullRequests: [pr("merged", { deploys: [web(false)] })],
    }),
    state: "merged",
    reason: "1 pull request landed on mainline; 1 pull request is not yet in production.",
  },
  {
    rule: "Complete by gate: scope confirmed at G3",
    given: evidence({
      workItems: [wi("done"), wi("proposed")],
      pullRequests: [pr("merged", { deploys: [web(false)] })],
      scopeConfirmedAtG3: true,
    }),
    state: "merged",
    reason: "1 pull request landed on mainline; 1 pull request is not yet in production.",
  },
  {
    rule: "A spec with unchecked tasks is not complete",
    given: evidence({ specs: [spec(true, [4, 5])], pullRequests: [pr("merged")] }),
    state: "building",
    reason: "1 merged pull request.",
  },
  {
    rule: "A deployable with no production signal stops the state at Merged",
    given: evidence({
      workItems: [wi("done")],
      pullRequests: [pr("merged", { deploys: [noSignal] })],
    }),
    state: "merged",
    reason:
      "1 pull request landed on mainline; docs-site has no production signal, so status stops at Merged.",
  },
  {
    rule: "Interpretation: PRs that touch no deployable cannot reach Shipped",
    given: evidence({ workItems: [wi("done")], pullRequests: [pr("merged")] }),
    state: "merged",
    reason: "1 pull request landed on mainline; no deployable covers the paths they touched.",
  },

  // Shipped: Merged, and production contains every landed commit.
  {
    rule: "Every landed PR is in a production deployment of the deployable it touched",
    given: evidence({
      workItems: [wi("done"), wi("done")],
      pullRequests: [
        pr("merged", { deploys: [web(true)] }),
        pr("merged", { deploys: [web(true)] }),
      ],
    }),
    state: "shipped",
    reason: "2 pull requests deployed to production (web).",
  },
  {
    rule: "Interpretation: a PR touching two deployables needs both in production",
    given: evidence({
      workItems: [wi("done")],
      pullRequests: [pr("merged", { deploys: [web(true), worker(false)] })],
    }),
    state: "merged",
    reason: "1 pull request landed on mainline; 1 pull request is not yet in production.",
  },
  {
    rule: "Interpretation: PRs that touch no deployable do not hold back Shipped",
    given: evidence({
      workItems: [wi("done")],
      pullRequests: [pr("merged", { deploys: [web(true), worker(true)] }), pr("merged")],
    }),
    state: "shipped",
    reason: "2 pull requests deployed to production (web and worker).",
  },
];

describe("feature state rules", () => {
  test.each(RULES)("$rule → $state", ({ given, state, reason }) => {
    const result = computeFeatureStatus(given);
    expect(result.state).toBe(state);
    expect(result.reason).toBe(reason);
  });
});

describe("progress", () => {
  test("done work items over all linked work items, removed ones left out", () => {
    const r = computeFeatureStatus(
      evidence({ workItems: [wi("done"), wi("in_progress"), wi("proposed"), wi("removed")] }),
    );
    expect(r.progress).toBeCloseTo(1 / 3);
  });

  test("optionally weighted by estimate", () => {
    const r = computeFeatureStatus(evidence({ workItems: [wi("done", 3), wi("proposed", 1)] }), {
      weightByEstimate: true,
    });
    expect(r.progress).toBe(0.75);
  });

  test("falls back to checked spec tasks when there are no work items", () => {
    const r = computeFeatureStatus(evidence({ specs: [spec(true, [2, 8])] }));
    expect(r.progress).toBe(0.25);
  });

  test("null when there is nothing to measure", () => {
    expect(computeFeatureStatus(evidence({ pullRequests: [pr("open")] })).progress).toBeNull();
  });
});

describe("last activity", () => {
  test("latest activity across linked evidence, ignoring removed and closed items", () => {
    const at = (d: string) => new Date(`2026-12-${d}T00:00:00Z`);
    const r = computeFeatureStatus(
      evidence({
        workItems: [
          { ...wi("done"), activityAt: at("01") },
          { ...wi("removed"), activityAt: at("20") },
        ],
        pullRequests: [
          { ...pr("merged"), activityAt: at("05") },
          { ...pr("closed"), activityAt: at("21") },
        ],
      }),
    );
    expect(r.lastActivityAt).toEqual(at("05"));
  });
});

// P1 rules, tracked in #33 (revert detection, sticky Shipped, status history, recompute).
describe("rules that apply to every state (P1, #33)", () => {
  test.todo("Shipped is sticky: later PRs show as follow-up activity");
  test.todo("A revert PR marks the original as reverted, and it stops counting as merged");
  test.todo("Shipped goes back only on a revert or a production rollback");
});
