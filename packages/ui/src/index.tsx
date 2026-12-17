import { FEATURE_STATE_LABELS, type FeatureState, progressSegments } from "@shipped/core";
import { Fragment } from "react";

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

/** "not_started" is drawn with the class "is-not-started". */
function stateClass(state: FeatureState | "flagged"): string {
  return `is-${state.replace("_", "-")}`;
}

// Breadcrumbs ----------------------------------------------------------------------------------

export type Crumb = { label: React.ReactNode; href?: string };

/** The page header in the sidebar shell. The last crumb is the current page. */
export function Crumbs({ items }: { items: Crumb[] }) {
  return (
    <nav className="keel-crumbs" aria-label="Breadcrumb">
      {items.map((item, i) => {
        const last = i === items.length - 1;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: crumbs are positional
          <span key={i} className="keel-cluster" style={{ gap: "var(--space-2)" }}>
            {i > 0 && <span aria-hidden="true">/</span>}
            {last ? (
              <span aria-current="page">{item.label}</span>
            ) : item.href ? (
              <a className="keel-crumbs__link" href={item.href}>
                {item.label}
              </a>
            ) : (
              <span>{item.label}</span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

// Stage strip ----------------------------------------------------------------------------------

export type Stage = {
  state: FeatureState | "flagged";
  count: number;
  /** Where pressing the segment goes, usually the same list filtered to this state. */
  href?: string;
};

/**
 * Proposed. Features by state in one row, the count inside each segment, widths in proportion.
 * With `active`, the matching segment is pressed and the others dim; give each segment an href
 * so pressing it filters the screen (and pressing the active one again clears the filter).
 * Pair it with one sentence under the strip that says what is shown.
 */
export function StageStrip({
  stages,
  active,
  label = "Features by state",
}: {
  stages: Stage[];
  active?: Stage["state"] | null;
  label?: string;
}) {
  const filtering = active != null;
  return (
    <nav className="keel-stages" aria-label={label}>
      {stages.map((stage) => {
        const name = stage.state === "flagged" ? "Flagged" : FEATURE_STATE_LABELS[stage.state];
        const body = (
          <>
            <span className="keel-stages__count">{stage.count}</span>
            <span className="keel-stages__label">{name}</span>
          </>
        );
        const style = { "--n": Math.max(stage.count, 1) } as React.CSSProperties;
        const pressed = filtering ? stage.state === active : undefined;
        return stage.href ? (
          <a
            key={stage.state}
            href={stage.href}
            className={`keel-stages__seg ${stateClass(stage.state)}`}
            style={style}
            aria-current={pressed ? "true" : undefined}
            data-dimmed={pressed === false ? "" : undefined}
          >
            {body}
          </a>
        ) : (
          <span
            key={stage.state}
            className={`keel-stages__seg ${stateClass(stage.state)}`}
            style={style}
          >
            {body}
          </span>
        );
      })}
    </nav>
  );
}

// Legend and workload --------------------------------------------------------------------------

/** A key for the state colours, shown above workload bars and timelines. */
export function Legend({ states }: { states: Stage["state"][] }) {
  return (
    <div className="keel-legend">
      {states.map((state) => (
        <span
          key={state}
          style={
            {
              "--c":
                state === "flagged" ? "var(--flag)" : `var(--state-${state.replace("_", "-")})`,
            } as React.CSSProperties
          }
        >
          {state === "flagged" ? "Flagged" : FEATURE_STATE_LABELS[state]}
        </span>
      ))}
    </div>
  );
}

export type WorkloadRow = {
  /** A person, release or initiative. Unowned work is its own row, named "Nobody". */
  name: React.ReactNode;
  /** Open work by state. Flagged work is drawn last, in the flag colour. */
  counts: Partial<Record<Stage["state"], number>>;
};

const LOAD_ORDER: Stage["state"][] = [
  "not_started",
  "specified",
  "building",
  "merged",
  "shipped",
  "flagged",
];

/**
 * Proposed. One stacked bar per row with the total at the right. Every bar is scaled to the
 * largest row in the section, so bars compare across rows.
 */
export function Workload({ rows }: { rows: WorkloadRow[] }) {
  const totals = rows.map((row) => LOAD_ORDER.reduce((sum, s) => sum + (row.counts[s] ?? 0), 0));
  const max = Math.max(1, ...totals);
  return (
    <div className="keel-load">
      {rows.map((row, i) => {
        const total = totals[i] ?? 0;
        const parts = LOAD_ORDER.filter((s) => (row.counts[s] ?? 0) > 0);
        const summary = parts
          .map(
            (s) =>
              `${row.counts[s]} ${s === "flagged" ? "flagged" : FEATURE_STATE_LABELS[s].toLowerCase()}`,
          )
          .join(", ");
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional
          <Fragment key={i}>
            <span className="keel-load__name">{row.name}</span>
            <div
              className="keel-load__bar"
              style={{ width: `${(total / max) * 100}%` }}
              role="img"
              aria-label={summary || "No open work"}
            >
              {parts.map((s) => (
                <span key={s} className={stateClass(s)} style={{ flex: row.counts[s] }} />
              ))}
            </div>
            <span className="keel-load__total">{total}</span>
          </Fragment>
        );
      })}
    </div>
  );
}

// Drawer ---------------------------------------------------------------------------------------

/** A definition list of facts: State, Initiative, Release, Owner, Target. Empty says None. */
export function Facts({ items }: { items: { term: string; value: React.ReactNode }[] }) {
  return (
    <dl className="keel-facts">
      {items.map((item) => (
        <Fragment key={item.term}>
          <dt>{item.term}</dt>
          <dd>{item.value ?? "None"}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

/**
 * Proposed. One item's detail beside a board or table. The head holds the key and the actions;
 * keep the full page one link away with `pageHref`. Closing is the caller's: pass `closeHref`
 * for a link, or render your own button in `actions`.
 */
export function Drawer({
  itemKey,
  title,
  pageHref,
  closeHref,
  actions,
  children,
}: {
  itemKey?: React.ReactNode;
  title: React.ReactNode;
  pageHref?: string;
  closeHref?: string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <aside className="keel-drawer" aria-label={typeof title === "string" ? title : undefined}>
      <div className="keel-drawer__head">
        {itemKey ? <span className="keel-key">{itemKey}</span> : <span />}
        <div className="keel-cluster">
          {pageHref && (
            <a className="keel-btn keel-btn--quiet" href={pageHref}>
              Open page
            </a>
          )}
          {actions}
          {closeHref && (
            <a className="keel-btn keel-btn--quiet" href={closeHref}>
              Close
            </a>
          )}
        </div>
      </div>
      <h2 className="keel-drawer__title">{title}</h2>
      {children}
    </aside>
  );
}

// Timeline -------------------------------------------------------------------------------------

export type TimelineBar = {
  /** 1-based month columns: start is the first month, end is one past the last. */
  start: number;
  end: number;
  /** The dates in words, such as "Dec 1 – Mar 31", or "Jira: Feb 1 – Apr 30" for imported dates. */
  label: string;
  state?: FeatureState;
  flagged?: boolean;
  /** Dates Shipped did not set, such as a target imported from Jira. Drawn dashed. */
  external?: boolean;
};

export type TimelineRow = {
  id: string;
  name: React.ReactNode;
  itemKey?: string;
  /** Under the name: "Initiative · 12 open", or a feature's state. */
  meta?: React.ReactNode;
  /** A feature under its initiative. */
  child?: boolean;
  bar?: TimelineBar | null;
  /** Shown in the track when there is no bar, such as a "No dates" button. */
  empty?: React.ReactNode;
};

/**
 * Proposed. Initiatives and features against months. `today` is where today falls across the
 * track, from 0 to 1; leave it out when today is off the chart. Wrap it in a box with
 * `overflow-x: auto` and a min-width on narrow screens.
 */
export function Timeline({
  months,
  rows,
  today,
  heading = "Initiatives and features",
}: {
  months: string[];
  rows: TimelineRow[];
  today?: number | null;
  heading?: string;
}) {
  const todayLine =
    today != null && today >= 0 && today <= 1 ? (
      <span className="keel-timeline__today" style={{ left: `${today * 100}%` }} />
    ) : null;
  return (
    <div className="keel-timeline" style={{ "--cols": months.length } as React.CSSProperties}>
      <div className="keel-timeline__label">
        <span className="keel-meta">{heading}</span>
      </div>
      <div className="keel-timeline__months">
        {months.map((m) => (
          <span key={m}>{m}</span>
        ))}
      </div>
      {rows.map((row) => {
        const bar = row.bar;
        const barClass = bar
          ? [
              "keel-timeline__bar",
              bar.external ? "is-external" : bar.state ? stateClass(bar.state) : "",
              bar.flagged ? "is-flagged" : "",
            ]
              .filter(Boolean)
              .join(" ")
          : "";
        return (
          <Fragment key={row.id}>
            <div className={row.child ? "keel-timeline__label is-child" : "keel-timeline__label"}>
              {row.child ? (
                <span>
                  {row.itemKey && <span className="keel-key">{row.itemKey}</span>} {row.name}
                </span>
              ) : (
                <strong>{row.name}</strong>
              )}
              {row.meta && <span className="keel-meta">{row.meta}</span>}
            </div>
            <div className="keel-timeline__track">
              {bar ? (
                <span className={barClass} style={{ gridColumn: `${bar.start} / ${bar.end}` }}>
                  {bar.label}
                </span>
              ) : (
                row.empty && <span className="keel-timeline__empty">{row.empty}</span>
              )}
              {todayLine}
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}
