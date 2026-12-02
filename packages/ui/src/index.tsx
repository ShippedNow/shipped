import { FEATURE_STATE_LABELS, type FeatureState, progressSegments } from "@shipped/core";

const SEGMENTS = ["specified", "building", "merged", "shipped"] as const;

/** The four-segment progress rail. Always pair it with the reason sentence for the state. */
export function StateRail({ state }: { state: FeatureState }) {
  const done = progressSegments(state);
  return (
    <div
      className="keel-rail"
      role="img"
      aria-label={`${FEATURE_STATE_LABELS[state]}, step ${done} of 4`}
    >
      {SEGMENTS.map((segment, i) => (
        <span key={segment} className={i < done ? "is-done" : undefined} />
      ))}
    </div>
  );
}

export function FlagChip({ children }: { children: React.ReactNode }) {
  return <span className="keel-flag">{children}</span>;
}
