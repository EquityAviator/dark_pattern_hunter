/**
 * Journey post-processing — runs after the navigator stops.
 *
 *   1. Timer / stock re-check (J2 procedure): pages that showed a countdown or
 *      a stock claim are loaded again in a background tab and read once more.
 *   2. Vision detection on the captured milestone screenshots with the
 *      `journey` prompt (the page's place in the flow and the instruments'
 *      measured facts; `journeyFacts`), then the proven-vs-claimed check in
 *      the runner (`verifyDetections`). Reasoning
 *      stays on: on small context windows the screenshot is sent at most
 *      1024px wide (fewer image tokens, more room to think), and a capture
 *      whose answer was all reasoning is re-asked in three category batches
 *      before any batch falls back to thinking off (`detectKeepingThinking`).
 *
 * The deterministic flow analyzer (`analyzeJourney`) runs in the runner
 * before and after these steps.
 */
import {
	type CaptureDetection,
	type JourneyRecord,
	type ModelCallStat,
	type RecheckRecord,
	extractStockClaims,
	extractTimers,
	journeyFacts,
	recheckTargets,
} from '@darkpatternhunter/agent';
import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import { TAXONOMY_ENTRIES } from '@darkpatternhunter/domain';
import { createInferenceService, detectKeepingThinking } from '@darkpatternhunter/inference';

/** Vision calls per journey (each capture is one call). */
const MAX_VISION_SHOTS = 8;
const RECHECK_SETTLE_MS = 2500;
const RECHECK_LOAD_TIMEOUT_MS = 20_000;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function waitForTabComplete(tabId: number, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error('page load timed out'));
    }, timeoutMs);
    const listener = (id: number, info: chrome.tabs.TabChangeInfo) => {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
  });
}

/** Load each target in a background tab and read its countdowns / stock claims again. */
export async function recheckPages(
  record: JourneyRecord,
  shouldStop: () => boolean,
): Promise<RecheckRecord[]> {
  const out: RecheckRecord[] = [];
  for (const target of recheckTargets(record)) {
    if (shouldStop()) break;
    let tabId: number | undefined;
    try {
      const tab = await chrome.tabs.create({ url: target.url, active: false });
      tabId = tab.id;
      if (tabId == null) throw new Error('could not open a tab');
      await waitForTabComplete(tabId, RECHECK_LOAD_TIMEOUT_MS);
      await sleep(RECHECK_SETTLE_MS); // client-rendered timers / stock badges
      const [result] = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => (document.body?.innerText ?? '').replace(/[ \t]+/g, ' ').slice(0, 20000),
      });
      const text = String(result?.result ?? '');
      out.push({
        url: target.url,
        at: new Date().toISOString(),
        stepIndex: target.stepIndex,
        timers: extractTimers(text),
        stockClaims: extractStockClaims(text),
      });
    } catch (error) {
      out.push({
        url: target.url,
        at: new Date().toISOString(),
        stepIndex: target.stepIndex,
        timers: [],
        stockClaims: [],
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      if (tabId != null) await chrome.tabs.remove(tabId).catch(() => undefined);
    }
  }
  return out;
}

/** Captured screenshots worth a vision call: milestone captures first, newest stage last. */
function visionTargets(record: JourneyRecord): { stepIndex: number; shotIndex: number }[] {
  const out: { stepIndex: number; shotIndex: number }[] = [];
  for (const step of record.steps) {
    step.screenshots.forEach((_, shotIndex) => out.push({ stepIndex: step.index, shotIndex }));
  }
  return out.slice(0, MAX_VISION_SHOTS);
}

/**
 * Re-encode a PNG capture so its long side is at most `maxSide` px (JPEG).
 * Vision models bill images by area (Qwen-VL: one token per 28×28 px), so a
 * 1920×1080 capture costs ~2.6K tokens and a 1024×576 one ~0.75K.
 */
async function fitImage(
  pngBase64: string,
  width: number,
  height: number,
  maxSide: number,
): Promise<{ dataUrl: string; width: number; height: number; scale: number }> {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  if (scale >= 1 || typeof OffscreenCanvas === 'undefined') {
    return { dataUrl: `data:image/png;base64,${pngBase64}`, width, height, scale: 1 };
  }
  const blob = await (await fetch(`data:image/png;base64,${pngBase64}`)).blob();
  const bitmap = await createImageBitmap(blob);
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
  const bytes = new Uint8Array(await out.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { dataUrl: `data:image/jpeg;base64,${btoa(binary)}`, width: w, height: h, scale };
}

export interface VisionRunStats {
  /** Captures that needed category batches. */
  batchedShots: number;
  /** Batches answered with thinking off (last resort). */
  noThinkBatches: number;
}

export async function runVisionDetection(
  record: JourneyRecord,
  model: DPHModelConfig,
  options: {
    domChars: number;
    /** Long-side cap for screenshots sent to the model (small context windows). */
    maxImageSide?: number;
    rateLimitDelayMs: number;
    /**
     * `journey` (default): flow position + the instruments' measured facts.
     * `viewport`: the plain single-screenshot prompt, for the evaluation's
     * screenshot-only baseline.
     */
    variant?: 'journey' | 'viewport';
    shouldStop: () => boolean;
    onProgress: (detections: CaptureDetection[], analysedShots: number) => void;
  },
): Promise<{
  detections: CaptureDetection[];
  analysedShots: number;
  errors: string[];
  stats: VisionRunStats;
  /** One entry per capture (all calls the capture needed), for cost tables. */
  calls: ModelCallStat[];
}> {
  const service = createInferenceService(model);
  const detections: CaptureDetection[] = [];
  const errors: string[] = [];
  const calls: ModelCallStat[] = [];
  let analysedShots = 0;
  const stats: VisionRunStats = { batchedShots: 0, noThinkBatches: 0 };
  const variant = options.variant ?? 'journey';
  const role: ModelCallStat['role'] = variant === 'viewport' ? 'baseline' : 'vision';
  const targets = visionTargets(record);

  for (const [i, t] of targets.entries()) {
    if (options.shouldStop()) break;
    if (i > 0 && options.rateLimitDelayMs > 0) await sleep(options.rateLimitDelayMs);
    const step = record.steps[t.stepIndex];
    const shot = step?.screenshots[t.shotIndex];
    if (!shot) continue;
    const started = performance.now();
    try {
      const image = await fitImage(shot.data, shot.width, shot.height, options.maxImageSide ?? Infinity);
      const response = await detectKeepingThinking(service, {
        screenshot: image.dataUrl,
        dom: step.evidence?.visibleText.slice(0, options.domChars),
        url: step.url,
        pageTitle: step.title,
        viewportIndex: t.shotIndex,
        viewportLabel: step.milestones.length ? `${step.milestones.join(', ')} page` : 'journey page',
        imageWidth: image.width,
        imageHeight: image.height,
        language: 'english',
        // Journey prompt: flow position + the instruments' measured facts for this page.
        promptVariant: variant,
        journeyContext: variant === 'journey' ? journeyFacts(record, t.stepIndex) : undefined,
        bboxSpace: 'pixelXYWH',
        taxonomy: TAXONOMY_ENTRIES,
        scanSessionId: record.id,
        modelConfig: model,
      });
      calls.push({
        role,
        model: model.modelName,
        ms: Math.round(performance.now() - started),
        ok: true,
        promptTokens: response.usage.promptTokens,
        completionTokens: response.usage.completionTokens,
      });
      if (response.mode === 'batched') stats.batchedShots++;
      stats.noThinkBatches += response.noThinkBatches;
      for (const f of response.failedBatches) errors.push(f);
      // Boxes come back in the sent image's pixels; map them to the capture.
      const k = 1 / image.scale;
      for (const d of response.detections) {
        detections.push({
          stepIndex: t.stepIndex,
          shotIndex: t.shotIndex,
          category: d.category,
          confidence: Number(d.confidence),
          severity: d.severity,
          evidence: d.evidence,
          description: d.description,
          bbox: d.hasBbox
            ? { x: d.bbox.x * k, y: d.bbox.y * k, width: d.bbox.width * k, height: d.bbox.height * k }
            : undefined,
        });
      }
    } catch (error) {
      calls.push({ role, model: model.modelName, ms: Math.round(performance.now() - started), ok: false });
      errors.push(error instanceof Error ? error.message : String(error));
    }
    analysedShots++;
    options.onProgress([...detections], analysedShots);
  }
  return { detections, analysedShots, errors, stats, calls };
}
