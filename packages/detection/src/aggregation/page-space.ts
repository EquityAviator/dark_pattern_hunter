/**
 * @darkpatternhunter/detection — Map detection bboxes into page (document) space.
 *
 * Detection bboxes are in screenshot image pixels, relative to the viewport at
 * capture time. Temporal-observer boxes and cross-viewport comparisons live in
 * page-document CSS pixels, so detections must be mapped before comparing:
 *
 *   cssBox  = bbox / imageScale         (image px → CSS px)
 *   pageBox = cssBox shifted by scrollY (viewport → document)
 */

import type { BoundingBox, DarkPatternDetection } from '@darkpatternhunter/domain';
import { deviceToCss, viewportToPageAbsolute } from '@darkpatternhunter/domain';

/**
 * The detection's bbox in page-document CSS pixels.
 *
 * Detections without a `captureContext` (manual / legacy) are returned as-is.
 */
export function detectionPageBox(d: DarkPatternDetection): BoundingBox {
  const ctx = d.captureContext;
  if (!ctx) return d.bbox;
  const scale = ctx.devicePixelRatio > 0 ? ctx.devicePixelRatio : 1;
  return viewportToPageAbsolute(deviceToCss(d.bbox, scale), { scrollY: ctx.scrollY });
}
