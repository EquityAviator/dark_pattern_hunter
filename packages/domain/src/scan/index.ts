/**
 * @darkpatternhunter/domain — Scan session and observation types.
 */

import type { BoundingBox } from '../coordinates/bounding-box.js';
import type { ViewportMetadata } from '../coordinates/conversion.js';
import type { DarkPatternDetection } from '../detection/index.js';
import type { TemporalEvidence } from '../evidence/index.js';

export interface ViewportCapture {
  readonly index: number;
  readonly screenshot: string;
  readonly hash: string;
  readonly scrollY: number;
  readonly viewport: ViewportMetadata;
  readonly size: { readonly width: number; readonly height: number };
  readonly phase: 'scan' | 'interact';
  readonly stepLabel: string;
}

export interface InteractionCandidate {
  readonly selector: string;
  readonly description: string;
  readonly priority: 'high' | 'medium' | 'low';
  readonly bbox: BoundingBox;
  readonly scrollY: number;
}

export interface ScanSession {
  readonly id: string;
  readonly tabId: number;
  readonly url: string;
  readonly startedAt: string;
  readonly endedAt?: string;
  readonly viewportCaptures: readonly ViewportCapture[];
  readonly interactionCandidates: readonly InteractionCandidate[];
  readonly visitedInteractions: readonly string[];
  readonly detections: readonly DarkPatternDetection[];
  readonly temporalEvidence?: TemporalEvidence;
  readonly reasoningLog: readonly ReasoningLogEntry[];
  readonly usedVision: boolean;
  readonly completed: boolean;
  readonly error?: string;
}

export interface ReasoningLogEntry {
  readonly phase: string;
  readonly action: string;
  readonly input: unknown;
  readonly output: unknown;
  readonly durationMs?: number;
  readonly timestamp: string;
}

export function createScanSession(tabId: number, url: string): ScanSession {
  return {
    id: `${tabId}-${Date.now()}`,
    tabId,
    url,
    startedAt: new Date().toISOString(),
    viewportCaptures: [],
    interactionCandidates: [],
    visitedInteractions: [],
    detections: [],
    reasoningLog: [],
    usedVision: true,
    completed: false,
  };
}
