/**
 * @darkpatternhunter/dataset — Detection summary computation.
 *
 * Migration target: replaces `calculateConfidenceScore` + summary construction
 * in `apps/chrome-extension/src/utils/analysisEngine.ts` and `datasetDB.ts`.
 */

import type { DarkPatternDetection, DetectionSummary } from '@darkpatternhunter/domain';

export function computeDetectionSummary(
  detections: readonly DarkPatternDetection[],
): DetectionSummary {
  const byCategory: Record<string, number> = {};
  const bySeverity: Record<string, number> = {};

  for (const d of detections) {
    byCategory[d.category] = (byCategory[d.category] ?? 0) + 1;
    bySeverity[d.severity] = (bySeverity[d.severity] ?? 0) + 1;
  }

  const sortedCategories = Object.entries(byCategory)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([cat]) => cat as DarkPatternDetection['category']);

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
