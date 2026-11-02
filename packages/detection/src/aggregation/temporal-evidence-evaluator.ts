/**
 * @darkpatternhunter/detection — Temporal evidence evaluator.
 *
 * Migration target: replaces `applyTemporalCrossCheck` in
 * `apps/chrome-extension/src/utils/agentAnalysis.ts`.
 *
 * Behavioral parity:
 *   - Only applies to FOMO / Urgency and Nagging categories.
 *   - For each detection of these categories, checks if its bbox overlaps
 *     any ticking timer / nagging popup bbox from the temporal observer.
 *   - If overlap: +0.05 confidence (cap 1.0), mark `temporalConfirmed: true`.
 *   - If no overlap: mark `temporalConfirmed: false` + add `reviewNote`.
 *
 * Temporal boxes are page-document CSS pixels, so each detection's bbox is
 * mapped into page space (via its `captureContext`) before the IoU test.
 */

import type { DarkPatternDetection, TemporalEvidence } from '@darkpatternhunter/domain';
import { bboxIoU, boostConfidence } from '@darkpatternhunter/domain';
import { detectionPageBox } from './page-space.js';

/** Categories that benefit from temporal cross-check. */
export const TEMPORAL_CROSS_CHECK_CATEGORIES = new Set([
  'FOMO / Urgency',
  'Nagging',
]);

/** Confidence boost for temporal confirmation. */
export const TEMPORAL_CONFIRMATION_BOOST = 0.05;

/** Minimum IoU for temporal overlap. */
export const TEMPORAL_OVERLAP_IOU_THRESHOLD = 0.1;

/**
 * Apply temporal cross-check to detections.
 *
 * Behaviorally equivalent: legacy `applyTemporalCrossCheck(labels, temporal)`.
 *
 * @param detections - The detections to cross-check (modified in place via map).
 * @param temporalEvidence - The temporal evidence from the observer.
 * @returns New array of detections with `temporalConfirmed` and possibly boosted confidence.
 */
export function applyTemporalCrossCheck(
  detections: readonly DarkPatternDetection[],
  temporalEvidence?: TemporalEvidence,
): DarkPatternDetection[] {
  if (!temporalEvidence) return [...detections];

  return detections.map((d) => {
    // Only FOMO / Urgency and Nagging get temporal cross-check.
    if (!TEMPORAL_CROSS_CHECK_CATEGORIES.has(d.category)) {
      return d;
    }

    // Determine which temporal bboxes to check against.
    const temporalBboxes =
      d.category === 'FOMO / Urgency'
        ? temporalEvidence.tickingTimers.map((t) => t.bbox)
        : temporalEvidence.naggingPopups.map((p) => p.bbox);

    // Check if any temporal bbox overlaps with the detection's bbox.
    const pageBox = detectionPageBox(d);
    const hasOverlap = temporalBboxes.some(
      (tempBbox) => bboxIoU(pageBox, tempBbox) >= TEMPORAL_OVERLAP_IOU_THRESHOLD,
    );

    if (hasOverlap) {
      return {
        ...d,
        confidence: boostConfidence(d.confidence, TEMPORAL_CONFIRMATION_BOOST),
        temporalConfirmed: true,
      };
    }

    return {
      ...d,
      temporalConfirmed: false,
      reviewNote:
        'No temporal evidence observed — may be static text/visual proxy only',
    };
  });
}
