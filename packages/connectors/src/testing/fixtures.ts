import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Recorded HTTP exchanges with a source. Connector tests replay them instead of calling ADO or
// GitHub, so the suite runs offline and is deterministic. Record real ones with recordingFetch
// (against a test org) and commit the scrubbed files under the connector's fixtures folder.

export interface RecordedExchange {
  /** What the fixture shows, e.g. "PR merged by squash". */
  note?: string;
  request: { method: string; url: string };
  response: { status: number; headers?: Record<string, string>; body: unknown };
}

/** Reads every *.json file in a folder. Each holds one exchange or an array of them. */
export function loadFixtures(dir: string): RecordedExchange[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .flatMap((f) => {
      const parsed = JSON.parse(readFileSync(join(dir, f), "utf8")) as
        | RecordedExchange
        | RecordedExchange[];
      return Array.isArray(parsed) ? parsed : [parsed];
    });
}

export interface ReplayFetch {
  fetch: typeof fetch;
  /** Every request made, in order, as "METHOD url". */
  calls: string[];
}

type FetchInput = Parameters<typeof fetch>[0];

const key = (method: string, url: string) => `${method.toUpperCase()} ${url}`;

/**
 * A fetch that answers from recorded exchanges, matched on method and full URL (query included).
 * When the same request was recorded more than once, answers come back in recorded order and the
 * last one repeats. An unrecorded request throws, naming it, so a missing fixture is obvious.
 */
export function replayFetch(exchanges: RecordedExchange[]): ReplayFetch {
  const queues = new Map<string, RecordedExchange[]>();
  for (const ex of exchanges) {
    const k = key(ex.request.method, ex.request.url);
    queues.set(k, [...(queues.get(k) ?? []), ex]);
  }
  const calls: string[] = [];
  const replay = async (input: FetchInput, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    const k = key(method, url);
    calls.push(k);
    const queue = queues.get(k);
    if (!queue?.length) throw new Error(`No recorded fixture for ${k}`);
    const ex =
      queue.length > 1 ? (queue.shift() as RecordedExchange) : (queue[0] as RecordedExchange);
    const body = ex.response.status === 204 ? null : JSON.stringify(ex.response.body);
    return new Response(body, {
      status: ex.response.status,
      headers: { "content-type": "application/json", ...ex.response.headers },
    });
  };
  return { fetch: replay as typeof fetch, calls };
}

// Headers and body fields that must never land in a committed fixture.
const SECRET_HEADERS = /^(authorization|cookie|set-cookie|x-.*-token|x-api-key)$/i;
const SECRET_FIELDS = /^(token|access_token|refresh_token|client_secret|private_key|pem|secret)$/i;

/** Replaces secrets in a recorded body with "[scrubbed]", recursively. */
export function scrub(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, SECRET_FIELDS.test(k) ? "[scrubbed]" : scrub(v)]),
    );
  }
  return value;
}

/**
 * Wraps a real fetch and records each exchange, with secrets scrubbed, into `sink`. Use it from a
 * one-off script against a test org, then write the sink to the connector's fixtures folder.
 */
export function recordingFetch(real: typeof fetch, sink: RecordedExchange[]): typeof fetch {
  return (async (input: FetchInput, init?: RequestInit) => {
    const res = await real(input, init);
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const text = await res.clone().text();
    let body: unknown = text;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      // Keep non-JSON bodies as text.
    }
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      if (!SECRET_HEADERS.test(k)) headers[k] = v;
    });
    sink.push({
      request: { method: (init?.method ?? "GET").toUpperCase(), url },
      response: { status: res.status, headers, body: scrub(body) },
    });
    return res;
  }) as typeof fetch;
}
