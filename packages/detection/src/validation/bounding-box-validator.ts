/**
 * @darkpatternhunter/detection — Bounding box validator.
 *
 * Migration target: replaces the bbox validation logic in
 * `apps/chrome-extension/src/utils/autoLabeling.ts` (`validateAutoLabel`).
 *
 * Behavioral parity:
 *   - Rejects boxes with zero/negative dimensions.
 *   - Clamps boxes to image bounds.
 *   - Enforces minimum 10px width/height.
 */

import type { BoundingBox } from '@darkpatternhunter/domain';
import { clampBboxToBounds } from '@darkpatternhunter/domain';

/** Minimum allowed bbox dimension (px). */
export const MIN_BBOX_DIMENSION = 10;

/** Maximum allowed bbox viewport ratio (rejects boxes > 80% of viewport). */
export const MAX_BBOX_VIEWPORT_RATIO = 0.8;

/**
 * Validate a bounding box.
 *
 * @returns The validated (clamped) bbox, or `null` if invalid.
 */
export function validateBoundingBox(
  box: BoundingBox,
  imageWidth: number,
  imageHeight: number,
): BoundingBox | null {
  // Reject zero/negative dimensions before clamping.
  if (box.width <= 0 || box.height <= 0) return null;

  // Clamp to image bounds.
  const clamped = clampBboxToBounds(box, imageWidth, imageHeight);

  // Enforce minimum dimensions.
  if (clamped.width < MIN_BBOX_DIMENSION || clamped.height < MIN_BBOX_DIMENSION) {
    return null;
  }

  // Reject boxes that are too large (> 80% of viewport in either dimension).
  if (
    clamped.width > imageWidth * MAX_BBOX_VIEWPORT_RATIO &&
    clamped.height > imageHeight * MAX_BBOX_VIEWPORT_RATIO
  ) {
    return null;
  }

  return clamped;
}

/**
 * Check whether a bbox intersects a vertical viewport range.
 *
 * Behaviorally equivalent: legacy `overlapsViewport` / `keepPatternsForViewport`.
 */
export function bboxIntersectsViewport(
  box: BoundingBox,
  viewportTop: number,
  viewportHeight: number,
): boolean {
  const boxBottom = box.y + box.height;
  const viewportBottom = viewportTop + viewportHeight;
  return boxBottom > viewportTop && box.y < viewportBottom;
}
