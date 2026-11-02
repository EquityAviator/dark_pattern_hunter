/**
 * @darkpatternhunter/browser — Bbox overlay rendering.
 *
 * Migration target: replaces `createHighlightOverlay()` in guardHighlighter.ts.
 *
 * Behavioral parity:
 *   - Smart snap-to-element via `document.elementFromPoint(centerX, centerY)`.
 *   - If element area < 2× AI box area, snap to element rect.
 *   - Otherwise, use AI coordinates directly.
 *   - Severity color borders.
 *   - Tooltip with type, severity, description, counter-measure.
 */

import type { DarkPatternDetection, BoundingBox } from '@darkpatternhunter/domain';
import { SEVERITY_COLORS } from './highlighter.js';

const MAX_SNAP_RATIO = 2.0;

/**
 * A highlight overlay element.
 */
export interface HighlightOverlay {
  readonly element: HTMLElement;
  remove(): void;
  focus(): void;
  unfocus(): void;
}

/**
 * Create a highlight overlay for a single detection.
 *
 * Behaviorally equivalent: legacy `createHighlightOverlay(pattern, index)`.
 */
export function createHighlightOverlay(
  detection: DarkPatternDetection,
  index: number,
  shadowRoot: ShadowRoot,
  options: { readonly isNormalized?: boolean; readonly screenshotSize?: { readonly width: number; readonly height: number } },
): HighlightOverlay | null {
  const container = document.createElement('div');
  container.className = 'dph-highlight';
  container.dataset.index = String(index);

  // Determine bbox in document-space CSS pixels.
  const docBbox = resolveBbox(detection, options);
  if (!docBbox) {
    // No bbox — render a corner badge.
    container.style.cssText += 'top:0;left:0;width:auto;height:auto;padding:4px 8px;';
    const badge = document.createElement('span');
    badge.className = 'dph-badge';
    badge.style.background = SEVERITY_COLORS[detection.severity] ?? SEVERITY_COLORS.medium;
    badge.textContent = `⚠ ${detection.category}`;
    container.appendChild(badge);
    shadowRoot.appendChild(container);
    return makeOverlay(container);
  }

  // Smart snap: try to find the actual DOM element at the center of the bbox.
  const snappedBbox = snapToElement(docBbox);
  const finalBbox = snappedBbox ?? docBbox;

  // Position the overlay. `.dph-highlight` is `position: fixed`, so place it
  // in viewport space now; scroll-sync keeps it there on later scrolls.
  container.style.left = `${finalBbox.x - window.scrollX}px`;
  container.style.top = `${finalBbox.y - window.scrollY}px`;
  container.style.width = `${finalBbox.width}px`;
  container.style.height = `${finalBbox.height}px`;
  container.style.borderColor = SEVERITY_COLORS[detection.severity] ?? SEVERITY_COLORS.medium;

  // Store document-space coordinates (for scroll sync).
  container.dataset.docLeft = String(finalBbox.x);
  container.dataset.docTop = String(finalBbox.y);
  container.dataset.docWidth = String(finalBbox.width);
  container.dataset.docHeight = String(finalBbox.height);

  // Add tooltip.
  const tooltip = document.createElement('div');
  tooltip.className = 'dph-tooltip';
  tooltip.innerHTML = `
    <strong>${detection.category}</strong>
    <span style="color:${SEVERITY_COLORS[detection.severity] ?? SEVERITY_COLORS.medium}">${detection.severity}</span><br/>
    ${detection.description}<br/>
    <em style="color:#86efac">${detection.counterMeasure}</em>
  `;
  container.appendChild(tooltip);

  shadowRoot.appendChild(container);
  return makeOverlay(container);
}

/**
 * Resolve a detection's bbox to document-space CSS pixels.
 *
 * The detection bbox is stored in screenshot image pixels, relative to the
 * viewport as it was at capture time. `captureContext` carries the device
 * pixel ratio and the scroll offset at capture so we can map:
 *
 *   image px  →  CSS viewport px  (divide by devicePixelRatio)
 *   CSS viewport px  →  document px  (add capture scrollY)
 *
 * When `captureContext` is absent (legacy / manual detections) we fall back to
 * treating the bbox as viewport-relative CSS pixels and add the current
 * scrollY, matching the old behavior.
 */
function resolveBbox(
  detection: DarkPatternDetection,
  options: { readonly isNormalized?: boolean; readonly screenshotSize?: { readonly width: number; readonly height: number } },
): BoundingBox | null {
  const bbox = detection.bbox;
  if (bbox.width <= 0 || bbox.height <= 0) return null;

  const ctx = detection.captureContext;
  if (ctx) {
    // Screenshot pixels → CSS pixels: the capture is at device resolution, so
    // dividing by devicePixelRatio yields CSS viewport coordinates.
    const dpr = ctx.devicePixelRatio > 0 ? ctx.devicePixelRatio : 1;
    return {
      x: bbox.x / dpr,
      y: bbox.y / dpr + ctx.scrollY,
      width: bbox.width / dpr,
      height: bbox.height / dpr,
      source: bbox.source,
    };
  }

  if (options.isNormalized && options.screenshotSize) {
    // Legacy Live Guard format: bbox is in normalized 0-1000 space relative to
    // the screenshot. De-normalize to CSS pixels then offset by current scroll.
    const sx = window.innerWidth / options.screenshotSize.width;
    const sy = window.innerHeight / options.screenshotSize.height;
    return {
      x: bbox.x * sx,
      y: bbox.y * sy + window.scrollY,
      width: bbox.width * sx,
      height: bbox.height * sy,
      source: bbox.source,
    };
  }

  // Fallback: bbox already in viewport-relative CSS pixels.
  return {
    x: bbox.x,
    y: bbox.y + window.scrollY,
    width: bbox.width,
    height: bbox.height,
    source: bbox.source,
  };
}

/**
 * Try to snap the bbox to an actual DOM element at its center.
 *
 * Behaviorally equivalent: legacy `elementFromPoint(centerX, centerY)` snap.
 */
function snapToElement(bbox: BoundingBox): BoundingBox | null {
  const centerX = bbox.x + bbox.width / 2 - window.scrollX;
  const centerY = bbox.y + bbox.height / 2 - window.scrollY;
  const element = document.elementFromPoint(centerX, centerY);
  if (!element) return null;

  const rect = element.getBoundingClientRect();
  const elementArea = rect.width * rect.height;
  const bboxArea = bbox.width * bbox.height;

  // If element is much bigger than the bbox, don't snap (it's likely a container).
  if (elementArea > bboxArea * MAX_SNAP_RATIO) return null;

  return {
    x: rect.left + window.scrollX,
    y: rect.top + window.scrollY,
    width: rect.width,
    height: rect.height,
    source: 'dom',
  };
}

function makeOverlay(element: HTMLElement): HighlightOverlay {
  return {
    element,
    remove() {
      element.remove();
    },
    focus() {
      element.classList.add('dph-focus');
      // Scroll into view.
      const rect = element.getBoundingClientRect();
      const targetY = window.scrollY + rect.top - window.innerHeight / 2 + rect.height / 2;
      window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
    },
    unfocus() {
      element.classList.remove('dph-focus');
    },
  };
}
