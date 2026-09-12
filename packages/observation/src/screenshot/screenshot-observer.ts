/**
 * @darkpatternhunter/observation — Screenshot observer via chrome.debugger.
 *
 * Migration target: replaces `apps/chrome-extension/src/utils/screenshotCapture.ts`.
 *
 * Behavioral parity:
 *   - Uses `chrome.debugger.attach` + `Page.captureScreenshot`.
 *   - `scaleFactor: 1` forces DPR=1 (critical — without this, VLM bboxes drift 2× on Retina).
 *   - Always detaches debugger in `finally`.
 *   - Falls back to `chrome.tabs.captureVisibleTab` if debugger attach fails.
 */

import type { Size } from '@darkpatternhunter/domain';

/**
 * A captured screenshot — base64 PNG (no data: prefix) + dimensions.
 */
export interface Screenshot {
  /** Base64-encoded PNG data (no `data:image/png;base64,` prefix). */
  readonly data: string;
  /** Screenshot dimensions in pixels (DPR=1). */
  readonly size: Size;
  /** ISO 8601 capture timestamp. */
  readonly capturedAt: string;
}

/**
 * Capture a screenshot of a tab via `chrome.debugger`.
 *
 * Behaviorally equivalent: legacy `captureTabScreenshot(tabId)` in screenshotCapture.ts.
 *
 * @param tabId - The Chrome tab ID to capture.
 * @returns Screenshot with base64 PNG data and dimensions.
 */
export async function captureTabScreenshot(tabId: number): Promise<Screenshot> {
  if (typeof chrome === 'undefined' || !chrome.debugger) {
    throw new Error('chrome.debugger API not available — must run in extension context');
  }

  // Try the debugger path first (gives us scaleFactor:1 control).
  try {
    await chrome.debugger.attach({ tabId }, '1.3');
    try {
      const result = (await chrome.debugger.sendCommand(
        { tabId },
        'Page.captureScreenshot',
        {
          format: 'png',
          quality: 90,
          fromSurface: true,
          captureBeyondViewport: false,
          scaleFactor: 1, // CRITICAL: forces DPR=1 so VLM bboxes map 1:1.
        },
      )) as { data: string; metadata?: { width?: number; height?: number } };

      // Get viewport dimensions via emulation.
      const layout = (await chrome.debugger.sendCommand(
        { tabId },
        'Emulation.getLayoutMetrics',
        {},
      )) as { layoutViewport?: { clientWidth?: number; clientHeight?: number } };

      const width = layout.layoutViewport?.clientWidth ?? result.metadata?.width ?? 1280;
      const height = layout.layoutViewport?.clientHeight ?? result.metadata?.height ?? 720;

      return {
        data: result.data,
        size: { width, height },
        capturedAt: new Date().toISOString(),
      };
    } finally {
      await chrome.debugger.detach({ tabId });
    }
  } catch {
    // Fall back to captureVisibleTab (requires activeTab, doesn't allow scaleFactor control).
    return captureVisibleTabFallback(tabId);
  }
}

/**
 * Fallback screenshot capture via `chrome.tabs.captureVisibleTab`.
 *
 * Behaviorally equivalent: legacy fallback in `captureTabScreenshot`.
 *
 * Note: This doesn't allow `scaleFactor:1`, so on Retina displays the image
 * will be 2× the CSS dimensions. Callers should be aware of this.
 */
async function captureVisibleTabFallback(tabId: number): Promise<Screenshot> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.captureVisibleTab) {
    throw new Error('No screenshot API available');
  }
  const tab = await chrome.tabs.get(tabId);
  if (!tab.windowId) {
    throw new Error(`Tab ${tabId} has no windowId`);
  }
  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
    format: 'png',
    quality: 90,
  });
  // Strip the `data:image/png;base64,` prefix.
  const base64 = dataUrl.split(',')[1] ?? dataUrl;
  // We don't know dimensions without decoding; caller can call getImageDimensions().
  return {
    data: base64,
    size: { width: 1280, height: 720 }, // Placeholder — caller should override.
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Compute a quick FNV-1a hash of a screenshot's base64 data for dedup.
 *
 * Behaviorally equivalent: legacy `quickImageHash` in agentAnalysis.ts.
 *
 * Samples 1024 evenly-spaced characters from the base64 string and computes
 * a 32-bit FNV-1a hash. This is fast (O(1024)) and sufficient for detecting
 * duplicate viewports.
 */
export function quickImageHash(base64Data: string): string {
  const sampleCount = 1024;
  const len = base64Data.length;
  const step = Math.max(1, Math.floor(len / sampleCount));
  let hash = 0x811c9dc5; // FNV-1a 32-bit offset basis.

  for (let i = 0; i < len; i += step) {
    hash ^= base64Data.charCodeAt(i);
    // FNV-1a 32-bit prime: 0x01000193.
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

/**
 * Check whether two screenshot hashes are "identical" (≥98% char match).
 *
 * Behaviorally equivalent: legacy `areViewportsIdentical(hashA, hashB)`.
 *
 * Used to stop the viewport scan early when the bottom of the page is reached
 * (consecutive screenshots look identical after hash).
 */
export function areScreenshotsIdentical(hashA: string, hashB: string): boolean {
  if (hashA.length !== hashB.length) return false;
  let matching = 0;
  for (let i = 0; i < hashA.length; i++) {
    if (hashA[i] === hashB[i]) matching++;
  }
  return matching / hashA.length >= 0.98;
}
