/**
 * @darkpatternhunter/browser — Shadow DOM highlighter.
 *
 * Migration target: replaces `apps/chrome-extension/src/extension/live-guard/guardHighlighter.ts` (918 lines).
 *
 * Behavioral parity:
 *   - Shadow DOM host (z-index 999999, pointer-events:none).
 *   - Per-pattern highlight box with severity color.
 *   - Tooltip on hover.
 *   - Smart snap-to-element via `document.elementFromPoint`.
 *   - Scroll/resize sync (store document-space coords, recompute on scroll).
 *
 * Improvements:
 *   - Splits the 918-line legacy file into focused modules:
 *     - `shadow-dom-host.ts` — Shadow DOM setup.
 *     - `bbox-overlay.ts` — bbox → DOM element mapping + overlay rendering.
 *     - `scroll-sync.ts` — scroll/resize sync logic.
 *   - Uses DPH domain types (`DarkPatternDetection`, `BoundingBox`).
 */

import type { DarkPatternDetection } from '@darkpatternhunter/domain';
import { ensureShadowDOM, type ShadowDOMHost } from './shadow-dom-host.js';
import { createHighlightOverlay, type HighlightOverlay } from './bbox-overlay.js';
import { attachScrollResizeSync, syncAllHighlightClientPositions } from './scroll-sync.js';

/**
 * Severity → color map.
 *
 * Behaviorally equivalent: legacy `SEVERITY_COLORS` in bboxOverlay.ts.
 */
export const SEVERITY_COLORS: Readonly<Record<string, string>> = Object.freeze({
  critical: '#dc2626', // red-600
  high: '#ea580c',     // orange-600
  medium: '#ca8a04',   // yellow-600
  low: '#16a34a',      // green-600
});

/**
 * The highlighter — renders dark pattern detection overlays on the page.
 */
export class Highlighter {
  private host: ShadowDOMHost | null = null;
  private readonly overlays: Map<number, HighlightOverlay> = new Map();

  /**
   * Show highlights for a list of detections.
   *
   * Behaviorally equivalent: legacy `showHighlights(patterns, screenshotSize, isNormalized)`.
   */
  async show(
    detections: readonly DarkPatternDetection[],
    options: { readonly isNormalized?: boolean; readonly screenshotSize?: { readonly width: number; readonly height: number } } = {},
  ): Promise<void> {
    this.clear();
    this.host = ensureShadowDOM();

    for (let i = 0; i < detections.length; i++) {
      const detection = detections[i];
      const overlay = createHighlightOverlay(detection, i, this.host.shadowRoot, options);
      if (overlay) {
        this.overlays.set(i, overlay);
      }
    }

    attachScrollResizeSync(() => Array.from(this.overlays.values()));
  }

  /**
   * Clear all highlights.
   *
   * Behaviorally equivalent: legacy `clearHighlights()`.
   */
  clear(): void {
    for (const overlay of this.overlays.values()) {
      overlay.remove();
    }
    this.overlays.clear();
    if (this.host) {
      this.host.clear();
    }
  }

  /**
   * Focus a specific pattern (scroll into view + yellow highlight).
   *
   * Behaviorally equivalent: legacy `focusPattern(index)`.
   */
  focus(index: number): void {
    // Remove focus from all.
    for (const overlay of this.overlays.values()) {
      overlay.unfocus();
    }
    const overlay = this.overlays.get(index);
    if (overlay) {
      overlay.focus();
    }
  }

  /**
   * Unfocus all patterns.
   */
  unfocus(): void {
    for (const overlay of this.overlays.values()) {
      overlay.unfocus();
    }
  }

  /**
   * Sync all highlight positions after a scroll or resize.
   */
  private syncPositions(): void {
    syncAllHighlightClientPositions(Array.from(this.overlays.values()));
  }

  /**
   * Force a manual sync (for testing).
   */
  forceSync(): void {
    this.syncPositions();
  }
}
