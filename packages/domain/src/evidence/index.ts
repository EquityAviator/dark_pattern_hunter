/**
 * @darkpatternhunter/domain — Evidence types.
 */

import type { BoundingBox } from '../coordinates/bounding-box.js';

export interface Evidence {
  readonly kind: 'visual' | 'dom' | 'temporal' | 'interaction' | 'rag';
  readonly collectedAt: string;
}

export interface VisualEvidence extends Evidence {
  readonly kind: 'visual';
  readonly screenshotHash: string;
  readonly viewportIndex: number;
  readonly verbatimText: string;
}

export interface DOMEvidence extends Evidence {
  readonly kind: 'dom';
  readonly selector: string;
  readonly elementHtml: string;
  readonly visible: boolean;
}

export interface TemporalEvidence extends Evidence {
  readonly kind: 'temporal';
  readonly tickingTimers: readonly TickingTimer[];
  readonly naggingPopups: readonly NaggingPopup[];
  readonly observedDurationMs: number;
}

export interface TickingTimer {
  readonly bbox: BoundingBox;
  readonly text: string;
  readonly changeCount: number;
}

export interface NaggingPopup {
  readonly bbox: BoundingBox;
  readonly text: string;
  readonly occurrences: number;
}

export interface InteractionEvidence extends Evidence {
  readonly kind: 'interaction';
  readonly interactionDescription: string;
  readonly beforeScreenshot: string;
  readonly afterScreenshot: string;
  readonly diffBbox?: BoundingBox;
  readonly changeRatio: number;
}

export interface RAGEvidence extends Evidence {
  readonly kind: 'rag';
  readonly priorUrl: string;
  readonly priorDomain: string;
  readonly priorPatterns: readonly unknown[];
  readonly priorPrices: readonly string[];
}

export type AnyEvidence = VisualEvidence | DOMEvidence | TemporalEvidence | InteractionEvidence | RAGEvidence;
