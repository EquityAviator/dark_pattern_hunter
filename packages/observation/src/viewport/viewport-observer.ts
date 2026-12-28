/**
 * @darkpatternhunter/observation — Viewport observer (multi-viewport scanning).
 *
 * Migration target: replaces the viewport scanning loop in
 * `apps/chrome-extension/src/extension/live-guard/index.tsx` (Phase 1)
 * and `apps/chrome-extension/src/utils/agentAnalysis.ts` (Phase 1 SCAN).
 */

import type { MarkCandidate, ViewportCapture, ViewportMetadata } from '@darkpatternhunter/domain';
import { captureTabScreenshot, quickImageHash, areScreenshotsIdentical, type Screenshot } from '../screenshot/screenshot-observer.js';
import { getViewportMeta, scrollTo, scrollToY } from '../dom/dom-observer.js';

/**
 * Options for viewport scanning.
 */
export interface ViewportScanOptions {
  /** Maximum number of viewports to capture (default 6). */
  readonly maxViewports?: number;
  /** Pause after each scroll to let lazy-loaded content load (default 1200ms). */
  readonly scrollSettleMs?: number;
  /** Viewport width to lock (default 1280). */
  readonly targetViewportWidth?: number;
  /**
   * Measures Set-of-Mark candidates right after each capture (same layout as
   * the screenshot). The extension passes Page Agent's evidence snapshot here.
   */
  readonly candidateSource?: CandidateSource;
}

/** Measures candidate elements in a tab's current viewport; never throws. */
export type CandidateSource = (tabId: number) => Promise<readonly MarkCandidate[]>;

const DEFAULT_VIEWPORT_OPTIONS: Required<Omit<ViewportScanOptions, 'candidateSource'>> = {
  maxViewports: 6,
  scrollSettleMs: 1200,
  targetViewportWidth: 1280,
};

/**
 * Capture multiple viewport screenshots by scrolling through the page.
 *
 * Behaviorally equivalent: legacy Phase 1 SCAN loop in agentAnalysis.ts.
 *
 * Stops early if:
 *   - Max viewports reached.
 *   - Bottom of page reached (consecutive screenshots are ≥98% identical by hash).
 *   - Scroll position doesn't change after a scroll attempt.
 *
 * @param tabId - Chrome tab ID.
 * @param options - Scan options.
 * @returns Array of viewport captures (0-indexed).
 */
export async function scanViewports(
  tabId: number,
  options: ViewportScanOptions = {},
): Promise<readonly ViewportCapture[]> {
  const opts = { ...DEFAULT_VIEWPORT_OPTIONS, ...options };
  const captures: ViewportCapture[] = [];
  let lastHash: string | null = null;
  let lastScrollY = -1;

  // Scroll to top first.
  await scrollTo(tabId, 'top');
  await sleep(opts.scrollSettleMs);

  for (let i = 0; i < opts.maxViewports; i++) {
    const meta = await getViewportMeta(tabId);

    // Stop if we've reached the bottom.
    if (meta.scrollY === lastScrollY) break;
    lastScrollY = meta.scrollY;

    // Capture screenshot.
    const screenshot = await captureTabScreenshot(tabId);
    const hash = quickImageHash(screenshot.data);

    // Stop if this screenshot is identical to the previous one (bottom reached).
    if (lastHash && areScreenshotsIdentical(lastHash, hash)) break;
    lastHash = hash;
    const candidates = opts.candidateSource ? await opts.candidateSource(tabId).catch(() => undefined) : undefined;

    captures.push({
      index: i,
      screenshot: screenshot.data,
      hash,
      scrollY: meta.scrollY,
      viewport: meta,
      size: screenshot.size,
      phase: 'scan',
      stepLabel: `Viewport ${i + 1}`,
      ...(candidates ? { candidates } : {}),
    });

    // Check if we've reached the bottom.
    const remainingScroll = meta.scrollHeight - (meta.scrollY + meta.height);
    if (remainingScroll <= 100) break;

    // Scroll down for the next viewport.
    await scrollTo(tabId, 'down');
    await sleep(opts.scrollSettleMs);
  }

  return captures;
}

/**
 * Capture a single viewport screenshot at a specific scroll position.
 *
 * Behaviorally equivalent: legacy `analyzeViewport` screenshot capture step.
 */
export async function captureViewportAt(
  tabId: number,
  scrollY: number,
  viewportIndex: number,
  stepLabel?: string,
  candidateSource?: CandidateSource,
): Promise<ViewportCapture> {
  await scrollToY(tabId, scrollY);
  await sleep(500); // Brief settle.
  const screenshot = await captureTabScreenshot(tabId);
  const candidates = candidateSource ? await candidateSource(tabId).catch(() => undefined) : undefined;
  const meta = await getViewportMeta(tabId);
  const hash = quickImageHash(screenshot.data);
  return {
    index: viewportIndex,
    screenshot: screenshot.data,
    hash,
    scrollY,
    viewport: meta,
    size: screenshot.size,
    phase: 'interact',
    stepLabel: stepLabel ?? `Viewport ${viewportIndex + 1}`,
    ...(candidates ? { candidates } : {}),
  };
}

/**
 * Compute the visual diff between two screenshots.
 *
 * Behaviorally equivalent: legacy `computeVisualDiff(beforeB64, afterB64)` in diffAnalyzer.ts.
 *
 * Uses 4× downsample + pixel walk. Returns the diff bbox in normalized 0-1000 space
 * and the change ratio.
 */
export async function computeVisualDiff(
  beforeBase64: string,
  afterBase64: string,
): Promise<{ readonly diffBbox: [number, number, number, number] | null; readonly changeRatio: number }> {
  // Decode both images.
  const beforeImg = await decodeImage(beforeBase64);
  const afterImg = await decodeImage(afterBase64);

  // 4× downsample.
  const dsW = Math.floor(beforeImg.width / 4);
  const dsH = Math.floor(beforeImg.height / 4);
  if (dsW === 0 || dsH === 0) {
    return { diffBbox: null, changeRatio: 0 };
  }

  const beforeData = downsampleImageData(beforeImg, dsW, dsH);
  const afterData = downsampleImageData(afterImg, dsW, dsH);

  // Pixel walk.
  let minDiffX = dsW;
  let minDiffY = dsH;
  let maxDiffX = 0;
  let maxDiffY = 0;
  let changedPixels = 0;

  for (let y = 0; y < dsH; y++) {
    for (let x = 0; x < dsW; x++) {
      const i = (y * dsW + x) * 4;
      const dr = Math.abs(beforeData[i] - afterData[i]);
      const dg = Math.abs(beforeData[i + 1] - afterData[i + 1]);
      const db = Math.abs(beforeData[i + 2] - afterData[i + 2]);
      if (dr > 30 || dg > 30 || db > 30) {
        changedPixels++;
        if (x < minDiffX) minDiffX = x;
        if (x > maxDiffX) maxDiffX = x;
        if (y < minDiffY) minDiffY = y;
        if (y > maxDiffY) maxDiffY = y;
      }
    }
  }

  const totalPixels = dsW * dsH;
  const changeRatio = changedPixels / totalPixels;

  if (changeRatio < 0.005) {
    return { diffBbox: null, changeRatio };
  }

  // Normalize to 0-1000.
  const diffBbox: [number, number, number, number] = [
    (minDiffX / dsW) * 1000,
    (minDiffY / dsH) * 1000,
    (maxDiffX / dsW) * 1000,
    (maxDiffY / dsH) * 1000,
  ];
  return { diffBbox, changeRatio };
}

/**
 * Decode a base64 PNG into an ImageData-like object.
 * Uses OffscreenCanvas if available, else falls back to a canvas element.
 */
async function decodeImage(base64: string): Promise<{ readonly width: number; readonly height: number; readonly data: Uint8ClampedArray }> {
  const dataUrl = base64.startsWith('data:') ? base64 : `data:image/png;base64,${base64}`;
  if (typeof OffscreenCanvas !== 'undefined') {
    const blob = await (await fetch(dataUrl)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to get 2D context');
    ctx.drawImage(bitmap, 0, 0);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { width: canvas.width, height: canvas.height, data: imageData.data };
  }
  // Fallback for non-browser contexts (shouldn't happen in extension).
  throw new Error('OffscreenCanvas not available — cannot decode image');
}

/**
 * Downsample ImageData by 1/N factor using nearest-neighbor.
 */
function downsampleImageData(
  img: { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray },
  targetW: number,
  targetH: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(targetW * targetH * 4);
  const xRatio = Math.floor(img.width / targetW);
  const yRatio = Math.floor(img.height / targetH);
  for (let y = 0; y < targetH; y++) {
    for (let x = 0; x < targetW; x++) {
      const srcX = x * xRatio;
      const srcY = y * yRatio;
      const srcIdx = (srcY * img.width + srcX) * 4;
      const dstIdx = (y * targetW + x) * 4;
      out[dstIdx] = img.data[srcIdx];
      out[dstIdx + 1] = img.data[srcIdx + 1];
      out[dstIdx + 2] = img.data[srcIdx + 2];
      out[dstIdx + 3] = img.data[srcIdx + 3];
    }
  }
  return out;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
