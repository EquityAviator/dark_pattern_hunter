/**
 * @darkpatternhunter/browser — Scroll/resize sync for highlight overlays.
 *
 * Migration target: replaces `attachHighlightScrollResizeSync` + `syncAllHighlightClientPositions`
 * in guardHighlighter.ts.
 *
 * Behavioral parity:
 *   - Each highlight stores dataset.docLeft/Top/Width/Height (document space).
 *   - On scroll/resize (capture phase), recompute client-space left/top from docLeft - scrollX.
 */

import type { HighlightOverlay } from './bbox-overlay.js';

let syncListenerAttached = false;
let activeOverlays: Iterable<HighlightOverlay> | null = null;

/**
 * Attach scroll/resize listeners that re-sync highlight positions.
 *
 * Behaviorally equivalent: legacy `attachHighlightScrollResizeSync`.
 *
 * Idempotent — only attaches once per page.
 */
export function attachScrollResizeSync(getOverlays: () => Iterable<HighlightOverlay>): void {
  if (syncListenerAttached) {
    activeOverlays = null;
  }
  activeOverlays = null; // Will be fetched via getOverlays on each event.
  if (syncListenerAttached) return;
  syncListenerAttached = true;

  const handler = () => {
    const overlays = getOverlays();
    syncAllHighlightClientPositions(overlays);
  };

  // Capture phase so we run before the page's own scroll handlers.
  window.addEventListener('scroll', handler, true);
  window.addEventListener('resize', handler, true);
}

/**
 * Sync all highlight positions (recompute client-space from document-space).
 *
 * Behaviorally equivalent: legacy `syncAllHighlightClientPositions`.
 */
export function syncAllHighlightClientPositions(overlays: Iterable<HighlightOverlay>): void {
  for (const overlay of overlays) {
    syncOneHighlightClientPosition(overlay);
  }
}

/**
 * Sync a single highlight's client-space position.
 */
function syncOneHighlightClientPosition(overlay: HighlightOverlay): void {
  const el = overlay.element;
  const docLeft = Number(el.dataset.docLeft);
  const docTop = Number(el.dataset.docTop);
  if (!Number.isFinite(docLeft) || !Number.isFinite(docTop)) return;

  el.style.left = `${docLeft - window.scrollX}px`;
  el.style.top = `${docTop - window.scrollY}px`;
}
