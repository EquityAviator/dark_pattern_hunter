/**
 * @darkpatternhunter/detection — Cross-viewport analyzer.
 *
 * Migration target: replaces Phase 4 (Contextual Verification) in
 * `apps/chrome-extension/src/extension/live-guard/index.tsx`.
 *
 * Behavioral parity:
 *   - For each detection, check if the same category appears in another viewport.
 *   - If yes (scroll delta < 400px), boost confidence by +0.1 (cap 1.0).
 *
 * Vertical distance is measured in page-document CSS pixels (via each
 * detection's `captureContext`), not with an assumed fixed viewport height.
 */

import type { DarkPatternDetection } from '@darkpatternhunter/domain';
import { boostConfidence } from '@darkpatternhunter/domain';
import { detectionPageBox } from './page-space.js';

/** Confidence boost for cross-viewport confirmation. */
export const CROSS_VIEWPORT_CONFIRMATION_BOOST = 0.1;

/** Maximum scroll delta (px) for two detections to be considered "same pattern in another viewport". */
export const CROSS_VIEWPORT_SCROLL_DELTA_THRESHOLD = 400;

/**
 * Apply cross-viewport verification to detections.
 *
 * Behaviorally equivalent: legacy Phase 4 in live-guard/index.tsx.
 *
 * @param detections - All detections across all viewports.
 * @returns New array with confidence boosts applied.
 */
export function applyCrossViewportVerification(
  detections: readonly DarkPatternDetection[],
): DarkPatternDetection[] {
  const pageY = new Map(detections.map((d) => [d, detectionPageBox(d).y]));
  return detections.map((d) => {
    // Find detections of the same type in another viewport.
    const sameTypeInOtherViewport = detections.filter(
      (other) =>
        other !== d &&
        other.category === d.category &&
        other.viewportIndex !== d.viewportIndex &&
        Math.abs(pageY.get(other)! - pageY.get(d)!) < CROSS_VIEWPORT_SCROLL_DELTA_THRESHOLD,
    );

    if (sameTypeInOtherViewport.length > 0) {
      return {
        ...d,
        confidence: boostConfidence(d.confidence, CROSS_VIEWPORT_CONFIRMATION_BOOST),
      };
    }

    return d;
  });
}
