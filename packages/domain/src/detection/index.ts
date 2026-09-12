/**
 * @darkpatternhunter/domain — Canonical dark pattern detection result.
 */

import type { BoundingBox } from '../coordinates/bounding-box.js';
import type { DetectionConfidence } from './confidence.js';
import type { DarkPatternCategory, DetectionSeverity } from '../taxonomy/index.js';
import type { AnyEvidence } from '../evidence/index.js';

export type DetectionSource = 'vlm' | 'dom-only' | 'merged' | 'verified' | 'manual';
export type VerificationStatus = 'auto' | 'verified' | 'rejected' | 'pending';

export interface DarkPatternDetection {
  readonly id: string;
  readonly category: DarkPatternCategory;
  readonly bbox: BoundingBox;
  readonly confidence: DetectionConfidence;
  readonly severity: DetectionSeverity;
  readonly evidence: string;
  readonly location: string;
  readonly description: string;
  readonly counterMeasure: string;
  readonly source: DetectionSource;
  readonly verificationStatus: VerificationStatus;
  readonly viewportIndex: number;
  readonly scanSessionId: string;
  readonly supportingEvidence: readonly AnyEvidence[];
  readonly temporalConfirmed?: boolean;
  readonly reviewNote?: string;
  readonly model: string;
  readonly createdAt: string;
  /**
   * The viewport capture this detection was produced from, so consumers can
   * map image-space bboxes back to page-document space:
   *   cssBox   = bbox / devicePixelRatio      (device → CSS pixels)
   *   docBox   = cssBox shifted by scrollY    (viewport → page absolute)
   * Absent for manually created / legacy-imported detections.
   */
  readonly captureContext?: {
    readonly scrollY: number;
    readonly devicePixelRatio: number;
    readonly imageWidth: number;
    readonly imageHeight: number;
  };
}

export interface DetectionSummary {
  readonly totalPatterns: number;
  readonly prevalenceScore: number;
  readonly primaryCategories: readonly DarkPatternCategory[];
  readonly byCategory: Readonly<Record<string, number>>;
  readonly bySeverity: Readonly<Record<string, number>>;
}
