/**
 * @darkpatternhunter/detection — Result merger.
 *
 * Migration target: replaces the dedup logic in
 * `apps/chrome-extension/src/utils/agentAnalysis.ts` (`deduplicatePatterns`).
 *
 * Behavioral parity:
 *   - Dedup by key: `${category}::${description|evidence}.slice(0, 80)`.
 *   - When a duplicate is found, keep the one with higher confidence.
 */

import type { DarkPatternDetection } from '@darkpatternhunter/domain';

/**
 * Build a dedup key for a detection.
 *
 * Behaviorally equivalent: legacy `deduplicatePatterns` key construction.
 */
export function buildDedupKey(d: { readonly category: string; readonly description: string; readonly evidence: string }): string {
  const text = (d.description || d.evidence || '').slice(0, 80);
  return `${d.category}::${text}`;
}

/**
 * Merge and deduplicate detections across viewports.
 *
 * Behaviorally equivalent: legacy `deduplicatePatterns(patterns)`.
 *
 * @param detections - All detections from all viewports.
 * @returns Deduplicated array, keeping the highest-confidence detection per key.
 */
export function mergeDetections(detections: readonly DarkPatternDetection[]): DarkPatternDetection[] {
  const byKey = new Map<string, DarkPatternDetection>();

  for (const d of detections) {
    const key = buildDedupKey(d);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, d);
      continue;
    }
    // Keep the one with higher confidence.
    if ((d.confidence as number) > (existing.confidence as number)) {
      byKey.set(key, d);
    }
  }

  return Array.from(byKey.values());
}

/**
 * Filter detections to those whose bbox intersects the specified viewport.
 *
 * Behaviorally equivalent: legacy `keepPatternsForViewport`.
 */
export function keepDetectionsForViewport(
  detections: readonly DarkPatternDetection[],
  viewportTop: number,
  viewportHeight: number,
): DarkPatternDetection[] {
  return detections.filter((d) => {
    const boxBottom = d.bbox.y + d.bbox.height;
    const viewportBottom = viewportTop + viewportHeight;
    return boxBottom > viewportTop && d.bbox.y < viewportBottom;
  });
}

/**
 * Compute a summary of detections for a dataset entry.
 *
 * Behaviorally equivalent: legacy `calculateConfidenceScore` + summary construction.
 */
export function computeDetectionSummary(
  detections: readonly DarkPatternDetection[],
): {
  readonly totalPatterns: number;
  readonly prevalenceScore: number;
  readonly primaryCategories: readonly string[];
  readonly byCategory: Readonly<Record<string, number>>;
  readonly bySeverity: Readonly<Record<string, number>>;
} {
  const byCategory: Record<string, number> = {};
  const bySeverity: Record<string, number> = {};

  for (const d of detections) {
    byCategory[d.category] = (byCategory[d.category] ?? 0) + 1;
    bySeverity[d.severity] = (bySeverity[d.severity] ?? 0) + 1;
  }

  const sortedCategories = Object.entries(byCategory)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([cat]) => cat);

  const prevalenceScore = detections.length > 0
    ? Math.min(1, detections.length / 10)
    : 0;

  return {
    totalPatterns: detections.length,
    prevalenceScore,
    primaryCategories: sortedCategories,
    byCategory,
    bySeverity,
  };
}
