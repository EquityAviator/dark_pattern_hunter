/**
 * @darkpatternhunter/domain — Dataset record types.
 */

import type { BoundingBox } from '../coordinates/bounding-box.js';
import type { DarkPatternDetection, DetectionSummary } from '../detection/index.js';
import type { ViewportCapture } from '../scan/index.js';
import type { TemporalEvidence } from '../evidence/index.js';

export type DatasetEntryStatus = 'raw' | 'auto' | 'verified';

export interface DatasetCollectionMetadata {
  readonly agentLoop?: {
    readonly steps: readonly string[];
    readonly screenshotCount: number;
    readonly viewportCount: number;
    readonly interactionCount: number;
    readonly usedVision: boolean;
  };
  readonly researchContext?: readonly string[];
  readonly userAgent: string;
  readonly pageTitle: string;
}

export interface DatasetEntry {
  readonly id: string;
  readonly url: string;
  readonly capturedAt: string;
  readonly timestampMs: number;
  readonly status: DatasetEntryStatus;
  readonly pageTitle: string;
  readonly userAgent: string;
  readonly thumbnail?: string;
  readonly viewportScreenshots: readonly ViewportCapture[];
  readonly detections: readonly DarkPatternDetection[];
  readonly temporalEvidence?: TemporalEvidence;
  readonly metadata: DatasetCollectionMetadata;
  readonly summary?: DetectionSummary;
  readonly schemaVersion: string;
  readonly taxonomyVersion: string;
}

export const DATASET_SCHEMA_VERSION = 'dph-dataset-v2';

export interface DatasetTrainingLabel {
  readonly entryId: string;
  readonly url: string;
  readonly viewportIndex: number;
  readonly category: string;
  readonly severity: string;
  readonly confidence: number;
  readonly bbox: BoundingBox;
  readonly bboxSource: 'vlm' | 'dom' | 'manual';
  readonly temporalConfirmed?: boolean;
  readonly reviewNote?: string;
  readonly labelSource: 'auto' | 'verified';
  readonly evidence: string;
  readonly location: string;
  readonly description: string;
}

export interface DatasetManifest {
  readonly version: string;
  readonly created: string;
  readonly updated: string;
  readonly nextId: number;
  readonly totalRaw: number;
  readonly totalAuto: number;
  readonly totalVerified: number;
  readonly totalExported: number;
  readonly urlsProcessed: readonly string[];
}
