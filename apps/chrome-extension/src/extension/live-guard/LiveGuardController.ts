/**
 * Live Guard — DPH-native controller.
 *
 * Replaces the legacy 884-line `live-guard/index.tsx` orchestration and the
 * orphaned v2 prototype. All detection work is delegated to
 * `ScanCoordinator` (`@darkpatternhunter/detection`); this class only wires
 * the services together, drives the page-side overlay through the content
 * script, and maintains the RAG session memory.
 */

import type {
  DarkPatternDetection,
  DetectionConfidence,
  RAGEvidence,
  ScanSession,
} from '@darkpatternhunter/domain';
import { getCounterMeasure, isDarkPatternCategory, TAXONOMY_ENTRIES } from '@darkpatternhunter/domain';
import { ScanCoordinator } from '@darkpatternhunter/detection';
import { createInferenceService } from '@darkpatternhunter/inference';
import {
  observePage,
  captureViewportAt,
  clickElement,
  extractTruncatedDOM,
} from '@darkpatternhunter/observation';
import { sendToContentScript } from '@darkpatternhunter/browser';
import { getDebug } from '@darkpatternhunter/configuration';
import { getActiveModelConfig } from '@darkpatternhunter/configuration';
import { retrievePageContext, storePageContext, type RAGContextEntry } from '../../utils/ragStore';

const debug = getDebug('live-guard');

export type LiveGuardLanguage = 'english' | 'urdu';

/**
 * Build a domain RAGEvidence from stored RAG context entries.
 */
function buildRagContext(entries: readonly RAGContextEntry[], url: string): RAGEvidence | undefined {
  if (entries.length === 0) return undefined;
  const priorPatterns = entries.flatMap((e) => e.detected_patterns ?? []);
  const priorPrices = entries.flatMap((e) => {
    const match = (e.dom_text ?? '').match(/\[DETECTED PRICES ON PAGE: ([^\]]+)\]/);
    return match ? match[1].split(',').map((p) => p.trim()) : [];
  });
  let domain = '';
  try {
    domain = new URL(entries[0].url ?? url).hostname;
  } catch {
    domain = url;
  }
  return {
    kind: 'rag',
    collectedAt: new Date().toISOString(),
    priorUrl: entries[0].url ?? url,
    priorDomain: domain,
    priorPatterns,
    priorPrices,
  };
}

/**
 * Convert a loosely-shaped stored pattern (legacy RAG entries) into a minimal
 * DarkPatternDetection the overlay can render.
 */
function ragPatternToDetection(raw: unknown, scanSessionId: string): DarkPatternDetection | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const category = (p.category ?? p.type) as string | undefined;
  if (!category) return null;
  const bboxArr = Array.isArray(p.bbox) ? (p.bbox as number[]) : null;
  const bbox =
    bboxArr && bboxArr.length === 4
      ? { x: bboxArr[0], y: bboxArr[1], width: bboxArr[2], height: bboxArr[3], source: 'vlm' as const }
      : { x: 0, y: 0, width: 0, height: 0, source: 'vlm' as const };
  const severity = (p.severity as DarkPatternDetection['severity']) || 'medium';
  const ctx = p.captureContext as DarkPatternDetection['captureContext'] | undefined;
  const captureContext =
    ctx && typeof ctx.scrollY === 'number' && typeof ctx.devicePixelRatio === 'number'
      ? ctx
      : undefined;
  return {
    id: `rag-${scanSessionId}-${Math.random().toString(36).slice(2, 8)}`,
    category: category as DarkPatternDetection['category'],
    bbox,
    confidence: ((p.confidence as number) ?? 0.75) as DetectionConfidence,
    severity,
    evidence: (p.evidence as string) ?? '',
    location: (p.location as string) ?? '',
    description: (p.description as string) ?? '',
    counterMeasure: isDarkPatternCategory(category) ? getCounterMeasure(category as never) : '',
    source: 'vlm',
    verificationStatus: 'auto',
    viewportIndex: 0,
    scanSessionId,
    supportingEvidence: [],
    model: (p.model as string) ?? 'rag-restore',
    createdAt: new Date().toISOString(),
    captureContext,
  };
}

/**
 * The Live Guard controller — orchestrates scans and page-side overlays.
 */
export class LiveGuardController {
  private currentSession: ScanSession | null = null;
  private currentTabId: number | null = null;
  private readonly sessionId = `lg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  /** UI progress listener (mutable so per-scan logs stream live). */
  progressListener: ((message: string) => void) | null = null;

  /** Prompt language for the live-guard variant. */
  language: LiveGuardLanguage = 'english';

  /**
   * Run a full Live Guard scan on the given tab.
   *
   * Behaviorally equivalent: legacy `analyzeCurrentPage()` — stabilize,
   * temporal dwell, viewport scan, VLM detect, interact, verify, aggregate.
   */
  async scan(tabId: number, url: string): Promise<ScanSession> {
    this.clearHighlights();
    this.currentTabId = tabId;

    const modelConfig = await getActiveModelConfig();
    if (!modelConfig || !modelConfig.modelName) {
      throw new Error('AI model not configured — open Settings to configure a provider.');
    }

    const emit = (msg: string) => this.progressListener?.(msg);
    emit('Retrieving prior session context (RAG)…');
    const ragEntries = await retrievePageContext(this.sessionId, url).catch(() => []);
    const ragContext = buildRagContext(ragEntries, url);

    const inferenceService = createInferenceService(modelConfig);
    const coordinator = new ScanCoordinator(
      inferenceService,
      async (t, u) => {
        const observation = await observePage(t, u, {
          maxViewports: 4,
          collectTemporal: true,
          discoverInteractions: true,
        });
        return {
          viewportCaptures: observation.viewportCaptures,
          interactionCandidates: observation.interactionCandidates,
          temporalEvidence: observation.temporalEvidence,
          dom: observation.dom,
        };
      },
      clickElement,
      captureViewportAt,
      {
        modelConfig,
        maxViewports: 4,
        maxInteractions: 3,
        doInteractions: true,
        minConfidence: 0.7,
        promptVariant: 'live-guard',
        language: this.language,
        taxonomy: TAXONOMY_ENTRIES,
        ragContext,
        onProgress: emit,
      },
    );

    this.currentSession = await coordinator.runScan(tabId, url);

    // Persist the journey step for multi-page detection (Sneaking/Obstruction).
    const dom = await extractTruncatedDOM(tabId, 2000).catch(() => '');
    void storePageContext(
      this.sessionId,
      url,
      dom,
      this.currentSession.detections.map((d) => ({
        type: d.category,
        description: d.description,
        severity: d.severity,
        location: d.location,
        evidence: d.evidence,
        confidence: d.confidence,
        bbox: [d.bbox.x, d.bbox.y, d.bbox.width, d.bbox.height],
        // Needed to map the image-space bbox back onto the page on restore.
        captureContext: d.captureContext,
        model: d.model,
      })),
    ).catch((e) => debug('RAG store failed:', e));

    await this.showHighlights(tabId, this.currentSession.detections);
    emit(`Scan complete: ${this.currentSession.detections.length} patterns flagged`);
    return this.currentSession;
  }

  /**
   * Render detections as overlays in the target tab via its content script.
   */
  async showHighlights(
    tabId: number,
    detections: readonly DarkPatternDetection[],
  ): Promise<void> {
    try {
      await sendToContentScript(tabId, {
        action: 'live-guard-show-highlights',
        patterns: detections,
        isNormalized: false,
      });
    } catch (err) {
      debug('show-highlights message failed (content script not ready?):', err);
    }
  }

  /**
   * Restore highlights from the last stored RAG scan of this URL (after the
   * user navigates back to an already-scanned page).
   */
  async restoreLastScan(tabId: number, url: string): Promise<DarkPatternDetection[]> {
    const entries = await retrievePageContext(this.sessionId, url, 1).catch(() => []);
    const match = entries.find((e) => e.url === url && (e.detected_patterns?.length ?? 0) > 0);
    if (!match) return [];
    const detections = match.detected_patterns
      .map((p) => ragPatternToDetection(p, this.sessionId))
      .filter((d): d is DarkPatternDetection => d !== null);
    if (detections.length > 0) {
      this.currentSession = this.currentSession
        ? { ...this.currentSession, detections }
        : this.currentSession;
      await this.showHighlights(tabId, detections);
      debug(`Restored ${detections.length} highlights for ${url}`);
    }
    return detections;
  }

  /**
   * Clear all page-side highlights.
   */
  async clearHighlights(tabId?: number): Promise<void> {
    const target = tabId ?? this.currentTabId;
    if (target !== null) {
      await sendToContentScript(target, { action: 'live-guard-clear-highlights' }).catch(
        () => undefined,
      );
    }
  }

  /**
   * Focus a specific pattern (scroll into view + yellow highlight).
   */
  async focusPattern(index: number): Promise<void> {
    if (this.currentTabId === null) return;
    await sendToContentScript(this.currentTabId, {
      action: 'live-guard-focus-pattern',
      index,
    }).catch(() => undefined);
  }

  /** Unfocus all patterns. */
  async unfocusPattern(): Promise<void> {
    if (this.currentTabId === null) return;
    await sendToContentScript(this.currentTabId, {
      action: 'live-guard-unfocus-pattern',
    }).catch(() => undefined);
  }

  getCurrentSession(): ScanSession | null {
    return this.currentSession;
  }

  getDetections(): readonly DarkPatternDetection[] {
    return this.currentSession?.detections ?? [];
  }

  /** Forget the current session (new browsing journey). */
  reset(): void {
    this.currentSession = null;
    void this.clearHighlights();
  }
}
