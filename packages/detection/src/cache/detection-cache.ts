/**
 * @darkpatternhunter/detection — Detection cache.
 *
 * Migration target: replaces the per-page-context portion of
 * `apps/chrome-extension/src/utils/ragStore.ts` (IndexedDB fallback) and
 * the in-memory detection cache concept from `agentAnalysis.ts`.
 *
 * Behavioral note:
 *   - The legacy `TaskCache` was a YAML file cache for Midscene plans/locates —
 *     NOT relevant to DPH detection. The new DetectionCache is an in-memory +
 *     IndexedDB cache for VLM detection results, keyed by:
 *       - screenshot hash
 *       - prompt version
 *       - taxonomy version
 *       - model name
 *     This allows skipping redundant VLM calls when re-scanning the same page.
 */

import type { DarkPatternDetection } from '@darkpatternhunter/domain';
import { TAXONOMY_VERSION } from '@darkpatternhunter/domain';

/**
 * A cache entry for detection results.
 */
export interface DetectionCacheEntry {
  readonly screenshotHash: string;
  readonly promptVersion: string;
  readonly taxonomyVersion: string;
  readonly modelName: string;
  readonly detections: readonly DarkPatternDetection[];
  readonly cachedAt: string;
}

/**
 * A cache key.
 */
export interface DetectionCacheKey {
  readonly screenshotHash: string;
  readonly promptVersion: string;
  readonly taxonomyVersion: string;
  readonly modelName: string;
}

/**
 * Build a cache key from individual components.
 */
export function buildCacheKey(
  screenshotHash: string,
  promptVersion: string,
  modelName: string,
): DetectionCacheKey {
  return {
    screenshotHash,
    promptVersion,
    taxonomyVersion: TAXONOMY_VERSION,
    modelName,
  };
}

/**
 * In-memory detection cache (LRU, max 100 entries).
 *
 * For persistence, use the IndexedDB-backed repository in
 * `@darkpatternhunter/persistence`.
 */
export class DetectionCache {
  private readonly entries = new Map<string, DetectionCacheEntry>();
  private readonly maxEntries: number;

  constructor(maxEntries: number = 100) {
    this.maxEntries = maxEntries;
  }

  /**
   * Look up a cache entry.
   */
  get(key: DetectionCacheKey): DetectionCacheEntry | null {
    const k = this.keyToString(key);
    const entry = this.entries.get(k);
    if (!entry) return null;
    // Move to end (LRU).
    this.entries.delete(k);
    this.entries.set(k, entry);
    return entry;
  }

  /**
   * Store a cache entry.
   */
  set(entry: DetectionCacheEntry): void {
    const k = this.keyToString({
      screenshotHash: entry.screenshotHash,
      promptVersion: entry.promptVersion,
      taxonomyVersion: entry.taxonomyVersion,
      modelName: entry.modelName,
    });
    this.entries.set(k, entry);
    // Evict oldest if over capacity.
    if (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest) this.entries.delete(oldest);
    }
  }

  /**
   * Clear all entries.
   */
  clear(): void {
    this.entries.clear();
  }

  /**
   * Get the current number of cached entries.
   */
  size(): number {
    return this.entries.size;
  }

  private keyToString(key: DetectionCacheKey): string {
    return `${key.screenshotHash}::${key.promptVersion}::${key.taxonomyVersion}::${key.modelName}`;
  }
}
