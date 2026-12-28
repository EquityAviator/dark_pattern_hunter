/**
 * @darkpatternhunter/observation — Browser observer (high-level page observation).
 *
 * Migration target: replaces `apps/chrome-extension/src/utils/fullPageCapture.ts`
 * and the high-level observation logic in `agentAnalysis.ts` and `live-guard/index.tsx`.
 *
 * Combines: screenshot, DOM, temporal, viewport, interaction observers into a single API.
 */

import type { ViewportCapture, ViewportMetadata, TemporalEvidence, InteractionCandidate } from '@darkpatternhunter/domain';
import { captureTabScreenshot, type Screenshot } from '../screenshot/screenshot-observer.js';
import { extractDOM, extractTruncatedDOM, getViewportMeta, lockViewportWidth, unlockViewportWidth, dismissPopups, scrollTo, scrollToY } from '../dom/dom-observer.js';
import { injectTemporalObserver, collectTemporalEvidence } from '../temporal/temporal-observer.js';
import { scanViewports, captureViewportAt, type ViewportScanOptions } from '../viewport/viewport-observer.js';
import { discoverInteractiveElements, clickElement } from '../interaction/interaction-observer.js';
/**
 * A full page observation — combines all evidence sources.
 */
export interface PageObservation {
  /** URL of the page. */
  readonly url: string;
  /** Initial viewport metadata. */
  readonly viewport: ViewportMetadata;
  /** Initial screenshot (before any interaction). */
  readonly initialScreenshot: Screenshot;
  /** Full DOM HTML (truncated). */
  readonly dom: string;
  /** Temporal evidence (if observer was injected). */
  readonly temporalEvidence?: TemporalEvidence;
  /** All viewport captures from the scan. */
  readonly viewportCaptures: readonly ViewportCapture[];
  /** Discovered interactive elements. */
  readonly interactionCandidates: InteractionCandidate[];
  /** ISO 8601 observation timestamp. */
  readonly observedAt: string;
}

/**
 * Options for observing a page.
 */
export interface ObservePageOptions extends ViewportScanOptions {
  /** Truncate DOM to this many characters (default 6000). */
  readonly domMaxChars?: number;
  /** Inject temporal observer and collect evidence (default true). */
  readonly collectTemporal?: boolean;
  /** Discover interactive elements (default true). */
  readonly discoverInteractions?: boolean;
  /** Dismiss popups before scanning (default true). */
  readonly dismissPopupsFirst?: boolean;
  /** Dwell time after injecting temporal observer (default 4000ms). */
  readonly temporalDwellMs?: number;
}

const DEFAULT_OBSERVE_OPTIONS: Required<Omit<ObservePageOptions, 'candidateSource'>> = {
  domMaxChars: 6000,
  collectTemporal: true,
  discoverInteractions: true,
  dismissPopupsFirst: true,
  temporalDwellMs: 4000,
  maxViewports: 6,
  scrollSettleMs: 1200,
  targetViewportWidth: 1280,
};

/**
 * Observe a page — the high-level entry point for the detection pipeline.
 *
 * Combines all observation steps:
 *   1. Lock viewport width.
 *   2. Dismiss popups.
 *   3. Inject temporal observer.
 *   4. Dwell for temporal observer to collect evidence.
 *   5. Capture initial screenshot + DOM.
 *   6. Scan viewports (multi-viewport capture).
 *   7. Discover interactive elements.
 *   8. Collect temporal evidence.
 *
 * Behaviorally equivalent: legacy Phase 0 (stabilize) + Phase 1 (scan) in agentAnalysis.ts.
 */
export async function observePage(
  tabId: number,
  url: string,
  options: ObservePageOptions = {},
): Promise<PageObservation> {
  const opts = { ...DEFAULT_OBSERVE_OPTIONS, ...options };

  // Phase 0: Stabilize.
  await lockViewportWidth(tabId, opts.targetViewportWidth);
  if (opts.dismissPopupsFirst) {
    await dismissPopups(tabId);
  }
  await scrollTo(tabId, 'top');

  if (opts.collectTemporal) {
    await injectTemporalObserver(tabId);
    await sleep(opts.temporalDwellMs);
  }

  // Capture initial state.
  const viewport = await getViewportMeta(tabId);
  const initialScreenshot = await captureTabScreenshot(tabId);
  const dom = await extractTruncatedDOM(tabId, opts.domMaxChars);

  // Phase 1: Scan viewports.
  const viewportCaptures = await scanViewports(tabId, opts);

  // Discover interactions.
  const interactionCandidates = opts.discoverInteractions
    ? await discoverInteractiveElements(tabId)
    : [];

  // Collect temporal evidence.
  const temporalEvidence = opts.collectTemporal
    ? (await collectTemporalEvidence(tabId)) ?? undefined
    : undefined;

  return {
    url,
    viewport,
    initialScreenshot,
    dom,
    temporalEvidence,
    viewportCaptures,
    interactionCandidates,
    observedAt: new Date().toISOString(),
  };
}

/**
 * Clean up observation resources (unlock viewport width).
 */
export async function cleanupObservation(tabId: number): Promise<void> {
  await unlockViewportWidth(tabId);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Re-export lower-level observers for direct use.
 */
export {
  captureTabScreenshot,
  extractDOM,
  extractTruncatedDOM,
  getViewportMeta,
  lockViewportWidth,
  unlockViewportWidth,
  dismissPopups,
  scrollTo,
  scrollToY,
  injectTemporalObserver,
  collectTemporalEvidence,
  scanViewports,
  captureViewportAt,
  discoverInteractiveElements,
  clickElement,
  type ViewportScanOptions,
  type Screenshot,
};
