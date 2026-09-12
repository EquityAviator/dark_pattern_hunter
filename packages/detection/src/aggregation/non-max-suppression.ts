/**
 * @darkpatternhunter/detection — Non-Maximum Suppression (NMS).
 *
 * Migration target: replaces `applyNMS` in
 * `apps/chrome-extension/src/utils/autoLabeling.ts`.
 *
 * Behavioral parity:
 *   - Sort by confidence descending.
 *   - Suppress overlapping boxes with IoU >= threshold (default 0.5).
 *   - Keep the highest-confidence box in each overlapping cluster.
 *
 * Improvement: generic over detection shape (works with any type that has a `bbox` and `confidence`).
 */

import type { BoundingBox, DetectionConfidence } from '@darkpatternhunter/domain';
import { bboxIoU } from '@darkpatternhunter/domain';

/** Default IoU threshold for suppression. */
export const DEFAULT_IOU_THRESHOLD = 0.5;

/** Default max patterns per viewport. */
export const DEFAULT_MAX_PATTERNS = 5;

/**
 * A detectable item — anything with a bbox and confidence.
 */
export interface Detectable {
  readonly bbox: BoundingBox;
  readonly confidence: DetectionConfidence;
}

/**
 * Apply Non-Maximum Suppression to a list of detections.
 *
 * Behaviorally equivalent: legacy `applyNMS(labels)` in autoLabeling.ts.
 *
 * @param detections - The detections to filter.
 * @param iouThreshold - IoU above which to suppress (default 0.5).
 * @param maxPatterns - Maximum patterns to keep (default 5).
 * @returns Filtered detections, sorted by confidence descending.
 */
export function applyNMS<T extends Detectable>(
  detections: readonly T[],
  iouThreshold: number = DEFAULT_IOU_THRESHOLD,
  maxPatterns: number = DEFAULT_MAX_PATTERNS,
): T[] {
  if (detections.length === 0) return [];

  // Sort by confidence descending.
  const sorted = [...detections].sort(
    (a, b) => (b.confidence as number) - (a.confidence as number),
  );

  const kept: T[] = [];
  const suppressed = new Set<number>();

  for (let i = 0; i < sorted.length; i++) {
    if (suppressed.has(i)) continue;
    if (kept.length >= maxPatterns) break;
    kept.push(sorted[i]);

    // Suppress all subsequent detections that overlap with this one.
    for (let j = i + 1; j < sorted.length; j++) {
      if (suppressed.has(j)) continue;
      const iou = bboxIoU(sorted[i].bbox, sorted[j].bbox);
      if (iou >= iouThreshold) {
        suppressed.add(j);
      }
    }
  }

  return kept;
}
