/**
 * @darkpatternhunter/detection — Scan coordinator.
 *
 * Migration target: replaces the 4-phase / 6-phase pipeline loops in:
 *   - `apps/chrome-extension/src/utils/agentAnalysis.ts` (`runAgentLoop`)
 *   - `apps/chrome-extension/src/extension/live-guard/index.tsx` (`analyzeCurrentPage`)
 */

import type {
  DarkPatternDetection,
  ScanSession,
  ViewportCapture,
  InteractionCandidate,
  TemporalEvidence,
  TaxonomyEntry,
  RAGEvidence,
} from '@darkpatternhunter/domain';
import { createScanSession, asDarkPatternCategory, asDetectionConfidence, getCounterMeasure, TAXONOMY_ENTRIES } from '@darkpatternhunter/domain';
import type { DetectionInferenceService, DetectionRequest, ValidatedDetection } from '@darkpatternhunter/inference';
import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import {
  applyNMS,
  applyTemporalCrossCheck,
  applyCrossViewportVerification,
  mergeDetections,
} from '../aggregation/index.js';
import type { DetectionCache } from '../cache/detection-cache.js';

/**
 * Options for the scan coordinator.
 */
export interface ScanCoordinatorOptions {
  readonly maxViewports?: number;
  readonly maxInteractions?: number;
  readonly temporalDwellMs?: number;
  readonly doInteractions?: boolean;
  readonly cache?: DetectionCache;
  readonly onProgress?: (message: string) => void;
  readonly modelConfig?: DPHModelConfig;
  readonly taxonomy?: readonly TaxonomyEntry[];
  /** Prompt style sent to the inference layer (default 'viewport'). */
  readonly promptVariant?: DetectionRequest['promptVariant'];
  /** Prompt language for variants that support it (default 'english'). */
  readonly language?: DetectionRequest['language'];
  /** Drop detections below this confidence before aggregation (default 0.5). */
  readonly minConfidence?: number;
  /** Prior-session RAG context (Live Guard multi-step memory). */
  readonly ragContext?: RAGEvidence;
  /**
   * Rewrite each viewport's request before it is sent (e.g. draw Set-of-Mark
   * numbers from the capture's DOM candidates and switch to the `marks` variant).
   */
  readonly prepareRequest?: (cap: ViewportCapture, request: DetectionRequest) => Promise<DetectionRequest>;
  /**
   * Most detections kept per viewport after NMS (default 5, sized for
   * whole-screenshot prompting; DOM-grounded mark labelling can afford more).
   */
  readonly maxPerViewport?: number;
}

const DEFAULT_OPTIONS: Required<
  Omit<ScanCoordinatorOptions, 'cache' | 'onProgress' | 'modelConfig' | 'taxonomy' | 'ragContext' | 'prepareRequest' | 'maxPerViewport'>
> = {
  maxViewports: 6,
  maxInteractions: 5,
  temporalDwellMs: 4000,
  doInteractions: true,
  promptVariant: 'viewport',
  language: 'english',
  minConfidence: 0.5,
};

/**
 * The scan coordinator — runs the full detection pipeline.
 */
export class ScanCoordinator {
  constructor(
    private readonly inferenceService: DetectionInferenceService,
    private readonly observePageFn: (tabId: number, url: string) => Promise<{
      viewportCaptures: readonly ViewportCapture[];
      interactionCandidates: readonly InteractionCandidate[];
      temporalEvidence?: TemporalEvidence;
      dom: string;
    }>,
    private readonly clickElementFn: (tabId: number, selector: string) => Promise<boolean>,
    private readonly captureViewportAtFn: (
      tabId: number,
      scrollY: number,
      viewportIndex: number,
      stepLabel?: string,
    ) => Promise<ViewportCapture>,
    private readonly options: ScanCoordinatorOptions = {},
  ) {}

  /**
   * Run a full scan.
   */
  async runScan(tabId: number, url: string): Promise<ScanSession> {
    const opts = { ...DEFAULT_OPTIONS, ...this.options };
    const session = createScanSession(tabId, url);
    const log = (msg: string) => opts.onProgress?.(msg);
    const taxonomy = this.options.taxonomy ?? TAXONOMY_ENTRIES;

    log('Phase 0: Stabilizing page');
    const observation = await this.observePageFn(tabId, url);
    const viewportCaptures = observation.viewportCaptures.slice(0, opts.maxViewports);
    const interactionCandidates = observation.interactionCandidates.slice(0, opts.maxInteractions);
    const temporalEvidence = observation.temporalEvidence;
    const dom = observation.dom;

    log(`Phase 1: Captured ${viewportCaptures.length} viewports`);

    log('Phase 2: Running VLM detection per viewport');
    const allDetections: DarkPatternDetection[] = [];
    for (const cap of viewportCaptures) {
      log(`  Detecting in viewport ${cap.index + 1}...`);
      const detections = await this.detectInViewport(cap, dom, url, session.id, temporalEvidence, taxonomy);
      allDetections.push(...detections);
    }

    let finalDetections = allDetections;
    // Interaction captures are kept alongside the scan captures so every
    // detection's viewportIndex resolves to a stored screenshot.
    let allCaptures: readonly ViewportCapture[] = viewportCaptures;

    if (opts.doInteractions && interactionCandidates.length > 0) {
      log(`Phase 3: Interacting with ${Math.min(interactionCandidates.length, opts.maxInteractions)} elements`);
      const interaction = await this.runInteractions(
        tabId,
        interactionCandidates,
        dom,
        url,
        session.id,
        temporalEvidence,
        taxonomy,
        opts.maxInteractions,
        nextCaptureIndex(viewportCaptures),
        log,
      );
      finalDetections = [...finalDetections, ...interaction.detections];
      allCaptures = [...viewportCaptures, ...interaction.captures];
    }

    log('Phase 4: Finalizing');
    finalDetections = finalDetections.filter((d) => (d.confidence as number) >= opts.minConfidence);
    // NMS is per-viewport: bboxes are image-space, so the same element at two
    // scroll positions must not suppress each other via IoU.
    finalDetections = applyNMSPerViewport(finalDetections, this.options.maxPerViewport);
    finalDetections = applyTemporalCrossCheck(finalDetections, temporalEvidence);
    finalDetections = applyCrossViewportVerification(finalDetections);
    finalDetections = mergeDetections(finalDetections);

    log(`Scan complete: ${finalDetections.length} unique detections`);

    return {
      ...session,
      viewportCaptures: allCaptures,
      interactionCandidates,
      visitedInteractions: [],
      detections: finalDetections,
      temporalEvidence,
      reasoningLog: [],
      usedVision: true,
      completed: true,
      endedAt: new Date().toISOString(),
    };
  }

  /**
   * Run VLM detection in a single viewport.
   */
  private async detectInViewport(
    cap: ViewportCapture,
    dom: string,
    url: string,
    scanSessionId: string,
    temporalEvidence: TemporalEvidence | undefined,
    taxonomy: readonly TaxonomyEntry[],
  ): Promise<DarkPatternDetection[]> {
    if (this.options.cache) {
      const cached = this.options.cache.get({
        screenshotHash: cap.hash,
        promptVersion: '2.0.0',
        taxonomyVersion: '1.0.0',
        modelName: this.options.modelConfig?.modelName ?? 'detection',
      });
      if (cached) {
        return [...cached.detections];
      }
    }

    const request: DetectionRequest = {
      screenshot: cap.screenshot,
      dom,
      url,
      viewportIndex: cap.index,
      imageWidth: cap.size.width,
      imageHeight: cap.size.height,
      language: this.options.language ?? 'english',
      promptVariant: this.options.promptVariant ?? 'viewport',
      bboxSpace: bboxSpaceForVariant(this.options.promptVariant ?? 'viewport'),
      taxonomy,
      scanSessionId,
      temporalEvidence,
      ragContext: this.options.ragContext,
      modelConfig: this.options.modelConfig ?? {
        provider: 'openai',
        modelName: 'gpt-4o',
        maxTokens: 2048,
        temperature: 0.1,
        supportsImages: true,
      },
    };

    const prepared = this.options.prepareRequest ? await this.options.prepareRequest(cap, request) : request;
    const response = await this.inferenceService.detect(prepared);
    const detections = response.detections.map((vd) =>
      validatedToDetection(vd, scanSessionId, cap, response.usage.modelName),
    );

    if (this.options.cache) {
      this.options.cache.set({
        screenshotHash: cap.hash,
        promptVersion: '2.0.0',
        taxonomyVersion: '1.0.0',
        modelName: this.options.modelConfig?.modelName ?? 'detection',
        detections,
        cachedAt: new Date().toISOString(),
      });
    }

    return detections;
  }

  /**
   * Run the interaction phase.
   */
  private async runInteractions(
    tabId: number,
    candidates: readonly InteractionCandidate[],
    dom: string,
    url: string,
    scanSessionId: string,
    temporalEvidence: TemporalEvidence | undefined,
    taxonomy: readonly TaxonomyEntry[],
    maxInteractions: number,
    firstCaptureIndex: number,
    log: (msg: string) => void,
  ): Promise<{ detections: DarkPatternDetection[]; captures: ViewportCapture[] }> {
    const detections: DarkPatternDetection[] = [];
    const captures: ViewportCapture[] = [];
    let interactionCount = 0;

    for (const candidate of candidates) {
      if (interactionCount >= maxInteractions) break;

      log(`  Clicking: ${candidate.description}`);
      const clicked = await this.clickElementFn(tabId, candidate.selector);
      if (!clicked) continue;

      interactionCount++;

      await sleep(1500);

      const cap = await this.captureViewportAtFn(
        tabId,
        candidate.scrollY,
        firstCaptureIndex + interactionCount - 1,
        `After clicking "${candidate.description}"`,
      );
      captures.push(cap);

      const interactionDetections = await this.detectInViewport(
        cap,
        dom,
        url,
        scanSessionId,
        temporalEvidence,
        taxonomy,
      );
      detections.push(...interactionDetections);
    }

    return { detections, captures };
  }
}

/**
 * Convert a `ValidatedDetection` (from the inference layer) to a full
 * `DarkPatternDetection` (the canonical domain object).
 */
function validatedToDetection(
  vd: ValidatedDetection,
  scanSessionId: string,
  cap: ViewportCapture,
  modelName: string,
): DarkPatternDetection {
  const counterMeasure = vd.counterMeasure ?? getCounterMeasure(vd.category);
  return {
    id: `${scanSessionId}-${cap.index}-${vd.category}-${Math.random().toString(36).slice(2, 8)}`,
    category: asDarkPatternCategory(vd.category),
    bbox: vd.bbox,
    confidence: asDetectionConfidence(vd.confidence as number),
    severity: vd.severity,
    evidence: vd.evidence,
    location: vd.location,
    description: vd.description,
    counterMeasure,
    source: 'vlm',
    verificationStatus: 'auto',
    viewportIndex: cap.index,
    scanSessionId,
    supportingEvidence: [],
    model: modelName || 'detection',
    createdAt: new Date().toISOString(),
    captureContext: {
      scrollY: cap.scrollY,
      // The screenshot observer captures with scaleFactor:1, so image pixels
      // usually equal CSS pixels. Derive the true image→CSS scale from the
      // capture itself instead of trusting the page's devicePixelRatio.
      devicePixelRatio:
        cap.viewport.width > 0 && cap.size.width > 0
          ? cap.size.width / cap.viewport.width
          : 1,
      imageWidth: cap.size.width,
      imageHeight: cap.size.height,
    },
  };
}

/**
 * Apply NMS independently within each viewport group, preserving relative
 * order across groups (interaction captures keep their own indices).
 */
function applyNMSPerViewport(detections: readonly DarkPatternDetection[], maxPerViewport?: number): DarkPatternDetection[] {
  const byViewport = new Map<number, DarkPatternDetection[]>();
  for (const d of detections) {
    const list = byViewport.get(d.viewportIndex);
    if (list) list.push(d);
    else byViewport.set(d.viewportIndex, [d]);
  }
  const out: DarkPatternDetection[] = [];
  for (const idx of [...byViewport.keys()].sort((a, b) => a - b)) {
    out.push(...applyNMS(byViewport.get(idx)!, undefined, maxPerViewport));
  }
  return out;
}

/**
 * The bbox coordinate space each prompt variant asks the model for.
 * Live Guard: [x1,y1,x2,y2] in 0–1000; viewport + dataset: [x,y,w,h] pixels.
 */
export function bboxSpaceForVariant(
  variant: NonNullable<DetectionRequest['promptVariant']>,
): NonNullable<DetectionRequest['bboxSpace']> {
  switch (variant) {
    case 'live-guard':
      return 'normalized01000';
    case 'viewport':
    case 'dataset':
      return 'pixelXYWH';
    default:
      return 'auto';
  }
}

/** First free capture index after the scan captures (interaction captures follow them). */
function nextCaptureIndex(captures: readonly ViewportCapture[]): number {
  return captures.reduce((max, c) => Math.max(max, c.index + 1), 0);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
