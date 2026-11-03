/**
 * Journey post-processing — runs after the navigator stops.
 *
 *   1. Timer / stock re-check (J2 procedure): pages that showed a countdown or
 *      a stock claim are loaded again in a background tab and read once more.
 *   2. Vision detection on the captured milestone screenshots, with the same
 *      detection service and taxonomy as Live Guard's quick scan.
 *
 * The deterministic flow analyzer (`analyzeJourney`) runs in the runner
 * before and after these steps.
 */
import {
	type CaptureDetection,
	type JourneyRecord,
	type RecheckRecord,
	extractStockClaims,
	extractTimers,
	recheckTargets,
} from '@darkpatternhunter/agent';
import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import { TAXONOMY_ENTRIES } from '@darkpatternhunter/domain';
import { createInferenceService } from '@darkpatternhunter/inference';

/** Vision calls per journey (each capture is one call). */
const MAX_VISION_SHOTS = 8;
const RECHECK_SETTLE_MS = 2500;
const RECHECK_LOAD_TIMEOUT_MS = 20_000;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function waitForTabComplete(tabId: number, timeoutMs: number): Promise<void> {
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

export async function runVisionDetection(
  record: JourneyRecord,
  model: DPHModelConfig,
  options: {
    domChars: number;
    rateLimitDelayMs: number;
    shouldStop: () => boolean;
    onProgress: (detections: CaptureDetection[], analysedShots: number) => void;
  },
): Promise<{ detections: CaptureDetection[]; analysedShots: number; errors: string[] }> {
  const service = createInferenceService(model);
  const detections: CaptureDetection[] = [];
  const errors: string[] = [];
  let analysedShots = 0;
  const targets = visionTargets(record);

  for (const [i, t] of targets.entries()) {
    if (options.shouldStop()) break;
    if (i > 0 && options.rateLimitDelayMs > 0) await sleep(options.rateLimitDelayMs);
    const step = record.steps[t.stepIndex];
    const shot = step?.screenshots[t.shotIndex];
    if (!shot) continue;
    try {
      const response = await service.detect({
        screenshot: shot.data,
        dom: step.evidence?.visibleText.slice(0, options.domChars),
        url: step.url,
        pageTitle: step.title,
        viewportIndex: t.shotIndex,
        viewportLabel: step.milestones.length ? `${step.milestones.join(', ')} page` : 'journey page',
        imageWidth: shot.width,
        imageHeight: shot.height,
        language: 'english',
        promptVariant: 'viewport',
        bboxSpace: 'pixelXYWH',
        taxonomy: TAXONOMY_ENTRIES,
        scanSessionId: record.id,
        modelConfig: model,
      });
      for (const d of response.detections) {
        detections.push({
          stepIndex: t.stepIndex,
          shotIndex: t.shotIndex,
          category: d.category,
          confidence: Number(d.confidence),
          severity: d.severity,
          evidence: d.evidence,
          description: d.description,
          bbox: d.hasBbox ? { x: d.bbox.x, y: d.bbox.y, width: d.bbox.width, height: d.bbox.height } : undefined,
        });
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
    analysedShots++;
    options.onProgress([...detections], analysedShots);
  }
  return { detections, analysedShots, errors };
}
