import { EDGE_KINDS, type EdgeKind, EVIDENCE_KINDS, type EvidenceKind } from "@shipped/core";
import { z } from "zod";

// The one contract every source implements (PRD: "Connectors and ingestion"). Adding Jira or
// GitLab later is a new module with no schema change.
//
// Ground rules every connector follows:
// - A webhook is a hint. handleWebhook authenticates and returns refs only; nothing in a payload
//   is trusted. The worker then calls snapshot() for each ref.
// - Items are keyed on the source's immutable ID. Names, URLs and paths are attributes.
// - snapshot() returns current state plus a source version. Newer versions win (ingestion, #24).
// - A 404 from the source means the item is gone: snapshot() returns { found: false }.
// - Connectors never write to the source, apart from creating their own webhook subscriptions.
// - Connectors do no database I/O. They talk to the source; the ingestion jobs persist.

export { EDGE_KINDS, type EdgeKind, EVIDENCE_KINDS, type EvidenceKind };

/** A scope is a project, repo or area path within a source. */
export interface Scope {
  /** The source's immutable ID for the scope, e.g. a GitHub repository ID. */
  externalId: string;
  kind: string;
  /** Display name. Mutable. */
  name: string;
}

/** Points at one item in a source. */
export interface ItemRef {
  kind: EvidenceKind;
  externalId: string;
  /** The scope the item belongs to, when the connector knows it. */
  scopeExternalId?: string;
}

export interface CommitRef {
  scopeExternalId: string;
  sha: string;
}

export const itemSnapshotSchema = z.object({
  kind: z.enum(EVIDENCE_KINDS),
  externalId: z.string().min(1),
  scopeExternalId: z.string().min(1).optional(),
  // ADO rev or GitHub updated_at. Must sort as text within one item, so newer compares greater.
  sourceVersion: z.string().min(1),
  url: z.url(),
  title: z.string(),
  // Normalised state. What it means depends on kind; mapping is configurable per source (#54).
  state: z.string().min(1),
  // The state exactly as the source names it.
  rawState: z.string(),
  // GitHub merge_commit_sha, ADO lastMergeCommit. Only for merged pull requests.
  landedCommit: z.string().min(7).optional(),
  openedAt: z.date().optional(),
  closedAt: z.date().optional(),
  attrs: z.record(z.string(), z.unknown()),
  edges: z.array(
    z.object({
      kind: z.enum(EDGE_KINDS),
      to: z.object({ kind: z.enum(EVIDENCE_KINDS), externalId: z.string().min(1) }),
    }),
  ),
});
export type ItemSnapshot = z.infer<typeof itemSnapshotSchema>;

export type SnapshotResult = { found: true; snapshot: ItemSnapshot } | { found: false };

export interface CheckResult {
  ok: boolean;
  /** One line a person can act on, e.g. "The app can't read pull requests in 2 repos." */
  message: string;
}

export interface ProvisionResult {
  /** created: a new subscription; repaired: an existing one fixed; unchanged: already healthy. */
  outcome: "created" | "repaired" | "unchanged" | "not_needed";
  message: string;
}

export interface HealthReport {
  /** healthy, degraded (on probation, recent failures), or down (disabled, unreachable). */
  status: "healthy" | "degraded" | "down";
  message: string;
  /** Failed deliveries the connector can ask the source to send again. */
  failedDeliveryIds?: string[];
}

export interface WebhookRequest {
  headers: Record<string, string>;
  /** The raw body, exactly as received. Signatures are computed over these bytes. */
  body: string;
}

export type WebhookResult =
  | { accepted: false; reason: string }
  | {
      accepted: true;
      deliveryId: string;
      eventType: string;
      /** The scope the delivery concerns, when it names one. */
      scopeExternalId?: string;
      /** Items to fetch. Empty for events that change no evidence (e.g. ping). */
      refs: ItemRef[];
    };

/** One page of enumerate(). Persist `cursor` after each page so a restart resumes there. */
export interface EnumeratePage {
  refs: ItemRef[];
  /** Pass back to continue. Null when there is nothing more. */
  cursor: string | null;
}

export interface Transition {
  field: string;
  oldValue: string | null;
  newValue: string | null;
  occurredAt: Date;
}

/** A connector bound to one source and its credentials. Created by the source's factory. */
export interface Connector {
  readonly kind: string;
  /** Credentials, permissions and reachability. */
  check(): Promise<CheckResult>;
  /** The scopes the credentials can see: projects, repos, area paths. */
  discover(): AsyncIterable<Scope>;
  /** Create or repair this source's webhook subscription for a scope. */
  provision(scope: Scope): Promise<ProvisionResult>;
  /** Subscription health: probation, disabled, failed deliveries. */
  health(scope: Scope): Promise<HealthReport>;
  /** Authenticate a delivery and return refs only. Never throws for a bad request. */
  handleWebhook(req: WebhookRequest): Promise<WebhookResult>;
  /** Items changed since `since`, in pages. One code path for backfill, polling and reconcile. */
  enumerate(scope: Scope, since: Date, cursor?: string | null): AsyncIterable<EnumeratePage>;
  /** Current state of one item, plus its source version. */
  snapshot(ref: ItemRef): Promise<SnapshotResult>;
  /** Past changes, where the source keeps them (ADO revisions). */
  history?(ref: ItemRef): AsyncIterable<Transition>;
  /** Whether the deployed commit contains the landed one. */
  contains(deployed: CommitRef, landed: CommitRef): Promise<boolean>;
}

/** Throw when the source is rate limiting; the job runner waits `retryAfterMs` and tries again. */
export class RateLimitedError extends Error {
  readonly retryAfterMs: number;
  constructor(retryAfterMs: number, message = "The source is rate limiting requests.") {
    super(message);
    this.name = "RateLimitedError";
    this.retryAfterMs = retryAfterMs;
  }
}

/** Validates a snapshot at the boundary, so a connector bug can't write a malformed row. */
export function parseSnapshot(value: unknown): ItemSnapshot {
  return itemSnapshotSchema.parse(value);
}
