/**
 * Agent Analysis — DPH-native facade.
 *
 * Replaces the legacy 821-line Midscene agent loop. The pipeline now lives in
 * the new stack:
 *
 *   @darkpatternhunter/observation   — Phase 0 stabilize + Phase 1 viewport scan
 *   @darkpatternhunter/detection     — ScanCoordinator (detect → interact → verify, NMS,
 *                                      temporal cross-check, cross-viewport merge)
 *   @darkpatternhunter/inference     — provider calls, prompts, parsing, validation
 *
 * This facade keeps the legacy exported contract (`ViewportCapture`,
 * `AgentAnalysisResult`, `runAgentLoop`, `agentPatternsToAutoLabels`) so the
 * dataset-collection UI and exporters work unchanged.
 */

import { getDebug } from '@darkpatternhunter/configuration';
import {
  observePage,
  captureViewportAt,
  clickElement,
} from '@darkpatternhunter/observation';
import { ScanCoordinator } from '@darkpatternhunter/detection';
import { createInferenceService } from '@darkpatternhunter/inference';
import { TAXONOMY_ENTRIES } from '@darkpatternhunter/domain';
import type {
  DarkPatternDetection,
  TemporalEvidence,
  ViewportCapture as DomainViewportCapture,
} from '@darkpatternhunter/domain';
import type { AutoLabel, TemporalContext } from './datasetDB';
import { enrichAutoLabel } from './datasetDB';
import { getActiveModelConfig } from '@darkpatternhunter/configuration';
import { isImageSupportError } from './autoLabeling';
import { createBudgetedDetectionService } from './visionBudget';
import { prepareMarksRequest } from './setOfMarks';
import { evidenceCandidateSource } from './evidenceCandidates';

const debug = getDebug('agent-analysis');

// ── Types (legacy-compatible contract) ──────────────────────────────────────

/** One viewport screenshot + the patterns detected in it */
export interface ViewportCapture {
  screenshot: string;           // base64 data URL (JPEG or PNG)
  patterns: AutoLabel[];        // patterns with bboxes RELATIVE to this screenshot (device pixels)
  viewportWidth: number;        // CSS pixels
  viewportHeight: number;       // CSS pixels
  scrollY: number;              // CSS pixels — page scroll offset when captured
  devicePixelRatio: number;     // DPR at capture time (screenshot is viewportWidth × DPR wide)
  stepLabel: string;            // "scan-0", "scan-1", "interact-expand", etc.
  phase: 'scan' | 'interact';   // which phase produced this viewport
}

export interface AgentAnalysisResult {
  patterns: AutoLabel[];        // all patterns across all viewports (flat)
  viewports: ViewportCapture[]; // every viewport = one YOLO training image
  agentSteps: string[];         // human-readable log
  screenshotCount: number;
  usedVision: boolean;
  /** Temporal evidence captured by the MutationObserver during the dwell period. */
  temporalContext?: TemporalContext | null;
}

// ── Mapping helpers ──────────────────────────────────────────────────────────

function toDataUrl(screenshot: string): string {
  return screenshot.startsWith('data:')
    ? screenshot
    : `data:image/png;base64,${screenshot}`;
}

function imageScaleOf(cap: DomainViewportCapture): number {
  return cap.viewport.width > 0 && cap.size.width > 0
    ? cap.size.width / cap.viewport.width
    : 1;
}

function detectionToAutoLabel(
  d: DarkPatternDetection,
  cap: DomainViewportCapture | undefined,
  tabId: number,
): AutoLabel {
  return {
    category: d.category,
    bbox: [d.bbox.x, d.bbox.y, d.bbox.width, d.bbox.height],
    confidence: d.confidence as number,
    model: d.model,
    description: d.description,
    severity: d.severity,
    location: d.location,
    evidence: d.evidence,
    viewportIndex: d.viewportIndex,
    viewportScrollY: cap?.scrollY,
    viewportWidth: cap?.viewport.width,
    viewportHeight: cap?.viewport.height,
    viewportId: `${tabId}_${d.viewportIndex}`,
    bboxSource: d.bbox.source === 'dom' ? 'dom' : 'vlm',
    temporalConfirmed: d.temporalConfirmed,
    reviewNote: d.reviewNote,
  };
}

function toLegacyTemporalContext(te: TemporalEvidence | undefined): TemporalContext | null {
  if (!te) return null;
  return {
    tickingTimers: te.tickingTimers.map((t) => ({
      bbox: [t.bbox.x, t.bbox.y, t.bbox.width, t.bbox.height],
      text: t.text,
      changeCount: t.changeCount,
    })),
    naggingPopups: te.naggingPopups.map((p) => ({
      bbox: [p.bbox.x, p.bbox.y, p.bbox.width, p.bbox.height],
      text: p.text,
      occurrences: p.occurrences,
    })),
    observedDurationMs: te.observedDurationMs,
  };
}

// ── Main entry ───────────────────────────────────────────────────────────────

/**
 * Run the full phased analysis loop on a tab.
 *
 * Behaviorally equivalent: legacy `runAgentLoop(tabId, onProgress)` —
 * stabilize → dismiss popups → temporal dwell → viewport scan → VLM detect →
 * interact → re-detect → temporal cross-check → dedupe. The implementation is
 * `ScanCoordinator.runScan()` from `@darkpatternhunter/detection`.
 */
export async function runAgentLoop(
  tabId: number,
  onProgress: (msg: string) => void = () => {},
): Promise<AgentAnalysisResult> {
  const agentSteps: string[] = [];
  const log = (msg: string) => {
    agentSteps.push(msg);
    onProgress(msg);
  };

  const modelConfig = await getActiveModelConfig();
  if (!modelConfig || !modelConfig.modelName) {
    throw new Error('AI model not configured');
  }

  const tab = await chrome.tabs.get(tabId);
  const url = tab.url ?? '';

  // Fit each viewport request to the model's window and keep reasoning on
  // (category batches before thinking-off), as journeys do. A viewport that
  // still fails is skipped, not the whole page.
  const budget = await createBudgetedDetectionService(createInferenceService(modelConfig), modelConfig, {
    onNote: log,
    isFatal: isImageSupportError,
  });
  const inferenceService = budget.service;

  // Analysis mode (ablation switch, chrome.storage 'dph-analysis-mode'): 'marks'
  // (default) labels numbered DOM elements; 'screenshot' is the earlier
  // whole-screenshot prompt.
  const mode = await getAnalysisMode();
  const useMarks = (variant: 'dataset' | 'dom-only') => variant === 'dataset' && mode === 'marks';
  log(`Analysis mode: ${mode}`);

  const buildCoordinator = (variant: 'dataset' | 'dom-only') =>
    new ScanCoordinator(
      inferenceService,
      async (t, u) => {
        // Candidates are measured with each capture (same layout) for Set-of-Mark labelling.
        const observation = await observePage(t, u, { maxViewports: 6, candidateSource: useMarks(variant) ? evidenceCandidateSource : undefined });
        return {
          viewportCaptures: observation.viewportCaptures,
          interactionCandidates: observation.interactionCandidates,
          temporalEvidence: observation.temporalEvidence,
          dom: observation.dom,
        };
      },
      clickElement,
      (t, y, i, label) => captureViewportAt(t, y, i, label, useMarks(variant) ? evidenceCandidateSource : undefined),
      {
        modelConfig,
        maxViewports: 6,
        maxInteractions: 5,
        doInteractions: true,
        promptVariant: variant,
        language: 'english',
        taxonomy: TAXONOMY_ENTRIES,
        onProgress: log,
        // Numbered DOM candidates on the screenshot; the model names marks (thinking off).
        prepareRequest: useMarks(variant) ? prepareMarksRequest : undefined,
        // DOM-grounded marks (plus a verifier) can keep more findings per section than the old 5.
        maxPerViewport: useMarks(variant) ? 12 : undefined,
      },
    );

  let session;
  let usedVision = modelConfig.supportsImages !== false;
  try {
    session = await buildCoordinator('dataset').runScan(tabId, url);
  } catch (err) {
    if (usedVision && isImageSupportError(err)) {
      debug('Model rejected images — falling back to DOM-only analysis:', err);
      log('Vision not supported by model — falling back to DOM-only analysis');
      usedVision = false;
      session = await buildCoordinator('dom-only').runScan(tabId, url);
    } else {
      throw err;
    }
  }

  const report = budget.report();
  if (report.viewports > 0 && report.failed.length === report.viewports) {
    // Nothing could be analysed: report the real cause instead of "no patterns".
    throw budget.firstError() ?? new Error(report.failed[0]);
  }
  if (report.batchedViewports || report.noThinkBatches || report.verifierCalls || report.failed.length) {
    const trimmed = report.compact ? ' (compact context: page text and screenshots trimmed)' : '';
    log(
      `Model budget: ${report.batchedViewports} viewport(s) answered in category batches, ${report.noThinkBatches} batch(es) with thinking off, verifier rejected ${report.verifierRejected} in ${report.verifierCalls} check(s), ${report.failed.length} skipped${trimmed}`,
    );
  }

  // ── Map the domain session back into the legacy contract ──────────────────
  const capsByIndex = new Map<number, DomainViewportCapture>();
  for (const cap of session.viewportCaptures) capsByIndex.set(cap.index, cap);

  const viewports: ViewportCapture[] = session.viewportCaptures.map((cap) => ({
    screenshot: toDataUrl(cap.screenshot),
    patterns: session.detections
      .filter((d) => d.viewportIndex === cap.index)
      .map((d) => detectionToAutoLabel(d, cap, tabId)),
    viewportWidth: cap.viewport.width,
    viewportHeight: cap.viewport.height,
    scrollY: cap.scrollY,
    devicePixelRatio: imageScaleOf(cap),
    stepLabel: cap.stepLabel ?? `scan-${cap.index}`,
    phase: cap.phase === 'interact' ? 'interact' : 'scan',
  }));

  const patterns = session.detections.map((d) =>
    enrichAutoLabel(
      detectionToAutoLabel(d, capsByIndex.get(d.viewportIndex), tabId),
    ),
  );

  log(
    `DONE: ${patterns.length} patterns, ${viewports.filter((v) => v.patterns.length > 0).length} annotated viewports, ${viewports.length} screenshots`,
  );

  return {
    patterns,
    viewports,
    agentSteps,
    screenshotCount: viewports.length,
    usedVision,
    temporalContext: toLegacyTemporalContext(session.temporalEvidence),
  };
}

/**
 * API compatibility shim: enrich raw agent patterns into dataset AutoLabels.
 */
export async function agentPatternsToAutoLabels(
  patterns: AutoLabel[],
): Promise<AutoLabel[]> {
  return patterns.map((p) => enrichAutoLabel(p));
}

export type AnalysisMode = 'marks' | 'screenshot';

/** Which single-page analysis path to use (default: numbered DOM marks). */
export async function getAnalysisMode(): Promise<AnalysisMode> {
  try {
    const v = (await chrome.storage.local.get('dph-analysis-mode'))['dph-analysis-mode'];
    return v === 'screenshot' ? 'screenshot' : 'marks';
  } catch {
    return 'marks';
  }
}
