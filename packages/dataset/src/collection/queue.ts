/**
 * @darkpatternhunter/dataset — collection queue logic (Phase 7).
 *
 * Pure scheduling for the resumable collection queue: what runs next (with a
 * minimum gap between visits to the same site), what happens after a failure
 * (one retry after a back-off), how a run interrupted by a closed panel or a
 * browser restart is recovered, and the canonical page key used to avoid
 * collecting the same page twice. Storage and browsing live in the extension.
 */

export type QueueMode = 'analyze' | 'journey';
export type QueueState = 'waiting' | 'running' | 'done' | 'failed' | 'skipped';

export interface QueueItem {
  id: string;
  url: string;
  /** Canonical page key (`canonicalPageKey`). */
  key: string;
  domain: string;
  mode: QueueMode;
  /** Journey script for `journey` items. */
  scriptId?: string;
  state: QueueState;
  attempts: number;
  /** Not before this time (ms) — set after a failure (back-off). */
  notBefore?: number;
  error?: string;
  addedAt: number;
  updatedAt: number;
  /** Dataset entries this item produced. */
  entryIds?: string[];
}

export interface QueuePolicy {
  /** Minimum time between two visits to the same site (ms). Default 20 s. */
  minGapPerSiteMs: number;
  /** Attempts before an item is marked failed. Default 2 (one retry). */
  maxAttempts: number;
  /** Wait before a retry (ms). Default 60 s. */
  retryBackoffMs: number;
}

export const DEFAULT_QUEUE_POLICY: QueuePolicy = {
  minGapPerSiteMs: 20_000,
  maxAttempts: 2,
  retryBackoffMs: 60_000,
};

/** Query parameters that only track the visit; they never change the page. */
const TRACKING_PARAM =
  /^(utm_\w+|spm|scm|fbclid|gclid|gbraid|wbraid|msclkid|mc_[ce]id|ref|ref_src|from|clickTrackInfo|search|trafficFrom|_ga|_gl|yclid|igshid|si)$/i;

/**
 * The same page under one key: lower-case host without "www.", no hash, no
 * tracking parameters, remaining parameters sorted, no trailing slash.
 */
export function canonicalPageKey(url: string): string {
  try {
    const u = new URL(url);
    const params = [...u.searchParams.entries()]
      .filter(([k]) => !TRACKING_PARAM.test(k))
      .sort(([a], [b]) => a.localeCompare(b));
    const query = params.length
      ? `?${params.map(([k, v]) => `${k}=${v}`).join('&')}`
      : '';
    const path = u.pathname.replace(/\/+$/, '') || '/';
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${path}${query}`;
  } catch {
    return url.trim();
  }
}

export function domainOfUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return 'unknown';
  }
}

let counter = 0;

/**
 * New queue items for URLs, skipping a page already waiting, running or done
 * in the same mode (and script). Returns the items to add and how many were
 * skipped as duplicates.
 */
export function planEnqueue(
  existing: readonly QueueItem[],
  urls: readonly string[],
  mode: QueueMode,
  options: { scriptId?: string; now?: number } = {},
): { add: QueueItem[]; duplicates: number } {
  const now = options.now ?? Date.now();
  const taken = new Set(
    existing
      .filter(
        (i) =>
          i.mode === mode &&
          i.scriptId === options.scriptId &&
          i.state !== 'failed' &&
          i.state !== 'skipped',
      )
      .map((i) => i.key),
  );
  const add: QueueItem[] = [];
  let duplicates = 0;
  for (const raw of urls) {
    const url = raw.trim();
    if (!url) continue;
    const key = canonicalPageKey(url);
    if (taken.has(key)) {
      duplicates++;
      continue;
    }
    taken.add(key);
    add.push({
      id: `q-${now.toString(36)}-${(counter++).toString(36)}`,
      url,
      key,
      domain: domainOfUrl(url),
      mode,
      ...(options.scriptId ? { scriptId: options.scriptId } : {}),
      state: 'waiting',
      attempts: 0,
      addedAt: now,
      updatedAt: now,
    });
  }
  return { add, duplicates };
}

/**
 * The next item to run, or how long to wait when every waiting item is held
 * back (per-site gap or retry back-off). Oldest first.
 */
export function pickNext(
  items: readonly QueueItem[],
  lastVisitByDomain: Readonly<Record<string, number>>,
  now = Date.now(),
  policy: QueuePolicy = DEFAULT_QUEUE_POLICY,
): { item?: QueueItem; waitMs?: number } {
  const waiting = items
    .filter((i) => i.state === 'waiting')
    .sort((a, b) => a.addedAt - b.addedAt || a.id.localeCompare(b.id));
  if (!waiting.length) return {};
  let soonest = Number.POSITIVE_INFINITY;
  for (const i of waiting) {
    const readyAt = Math.max(
      i.notBefore ?? 0,
      (lastVisitByDomain[i.domain] ?? Number.NEGATIVE_INFINITY) +
        policy.minGapPerSiteMs,
    );
    if (readyAt <= now) return { item: i };
    soonest = Math.min(soonest, readyAt);
  }
  return { waitMs: Math.max(0, soonest - now) };
}

/** State after a failed attempt: a retry after the back-off, or failed for good. */
export function afterFailure(
  item: QueueItem,
  error: string,
  now = Date.now(),
  policy: QueuePolicy = DEFAULT_QUEUE_POLICY,
): QueueItem {
  const attempts = item.attempts + 1;
  return attempts < policy.maxAttempts
    ? {
        ...item,
        attempts,
        state: 'waiting',
        notBefore: now + policy.retryBackoffMs,
        error,
        updatedAt: now,
      }
    : { ...item, attempts, state: 'failed', error, updatedAt: now };
}

export function afterSuccess(
  item: QueueItem,
  entryIds: string[],
  now = Date.now(),
): QueueItem {
  return {
    ...item,
    attempts: item.attempts + 1,
    state: 'done',
    entryIds,
    error: undefined,
    notBefore: undefined,
    updatedAt: now,
  };
}

/** Items left `running` by a closed panel or a browser restart go back to waiting. */
export function recoverInterrupted(
  items: readonly QueueItem[],
  now = Date.now(),
): QueueItem[] {
  return items
    .filter((i) => i.state === 'running')
    .map((i) => ({ ...i, state: 'waiting' as const, updatedAt: now }));
}

export function queueCounts(
  items: readonly QueueItem[],
): Record<QueueState, number> {
  const c: Record<QueueState, number> = {
    waiting: 0,
    running: 0,
    done: 0,
    failed: 0,
    skipped: 0,
  };
  for (const i of items) c[i.state]++;
  return c;
}
