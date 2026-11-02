/**
 * @darkpatternhunter/observation — Screenshot observer via chrome.debugger.
 *
 * Migration target: replaces `apps/chrome-extension/src/utils/screenshotCapture.ts`.
 *
 * Behavioral parity:
 *   - Uses `chrome.debugger.attach` + `Page.captureScreenshot`.
 *   - `clip.scale: 1` requests CSS-pixel output; the reported size is always
 *     read from the PNG itself, so HiDPI / scaled displays stay consistent.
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

  // Try the debugger path first (gives us clip.scale control).
  try {
    await chrome.debugger.attach({ tabId }, '1.3');
    try {
      // CSS-pixel geometry of the visible viewport. (The CDP command is
      // `Page.getLayoutMetrics` — there is no `Emulation.getLayoutMetrics`.)
      const metrics = (await chrome.debugger.sendCommand(
        { tabId },
        'Page.getLayoutMetrics',
        {},
      )) as {
        cssVisualViewport?: { pageX: number; pageY: number; clientWidth: number; clientHeight: number };
        cssLayoutViewport?: { pageX: number; pageY: number; clientWidth: number; clientHeight: number };
      };
      const vv = metrics.cssVisualViewport ?? metrics.cssLayoutViewport;

      // Page.captureScreenshot has no top-level scale option — the output
      // scale is set through `clip.scale`. Clip x/y are page (document) CSS px.
      const result = (await chrome.debugger.sendCommand(
        { tabId },
        'Page.captureScreenshot',
        {
          format: 'png',
          fromSurface: true,
          captureBeyondViewport: false,
          ...(vv
            ? {
                clip: {
                  x: vv.pageX,
                  y: vv.pageY,
                  width: vv.clientWidth,
                  height: vv.clientHeight,
                  scale: 1,
                },
              }
            : {}),
        },
      )) as { data: string };

      // Report the image's REAL pixel size (read from the PNG header), never
      // the CSS viewport size — on HiDPI / scaled displays they differ, and
      // every bbox downstream is validated and mapped against this size.
      const size =
        readPngSize(result.data) ??
        (vv
          ? { width: Math.round(vv.clientWidth), height: Math.round(vv.clientHeight) }
          : { width: 1280, height: 720 });

      return {
        data: result.data,
        size,
        capturedAt: new Date().toISOString(),
      };
    } finally {
      await chrome.debugger.detach({ tabId }).catch(() => undefined);
    }
  } catch {
    // Fall back to captureVisibleTab (requires activeTab, captures at device resolution).
    return captureVisibleTabFallback(tabId);
  }
}

/**
 * Read a PNG's pixel dimensions from its IHDR chunk.
 *
 * Works on raw base64 or a `data:` URL, in any JS context (no image decode).
 * Returns `null` if the data is not a PNG.
 */
export function readPngSize(base64OrDataUrl: string): Size | null {
  const comma = base64OrDataUrl.startsWith('data:') ? base64OrDataUrl.indexOf(',') : -1;
  const base64 = comma >= 0 ? base64OrDataUrl.slice(comma + 1) : base64OrDataUrl;
  // 24 header bytes = 32 base64 chars: signature(8) + length(4) + "IHDR"(4) + width(4) + height(4).
  let header: string;
  try {
    header = atob(base64.slice(0, 32));
  } catch {
    return null;
  }
  if (header.length < 24 || header.slice(1, 4) !== 'PNG' || header.slice(12, 16) !== 'IHDR') {
    return null;
  }
  const u32 = (o: number) =>
    ((header.charCodeAt(o) << 24) |
      (header.charCodeAt(o + 1) << 16) |
      (header.charCodeAt(o + 2) << 8) |
      header.charCodeAt(o + 3)) >>>
    0;
  const width = u32(16);
  const height = u32(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

/**
 * Fallback screenshot capture via `chrome.tabs.captureVisibleTab`.
 *
 * Behaviorally equivalent: legacy fallback in `captureTabScreenshot`.
 *
 * Note: this captures at device resolution, so on HiDPI displays the image is
 * larger than the CSS viewport. The reported size is the real image size.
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
  });
  // Strip the `data:image/png;base64,` prefix.
  const base64 = dataUrl.split(',')[1] ?? dataUrl;
  return {
    data: base64,
    size: readPngSize(base64) ?? { width: 1280, height: 720 },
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
