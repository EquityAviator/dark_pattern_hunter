/**
 * @darkpatternhunter/dataset — Dataset service.
 *
 * Migration target: replaces `apps/chrome-extension/src/utils/datasetDB.ts` (business logic).
 * The IndexedDB persistence is delegated to `@darkpatternhunter/persistence`.
 */

import type {
  DatasetEntry,
  DatasetTrainingLabel,
  DarkPatternDetection,
  ViewportCapture,
  TemporalEvidence,
  DetectionSummary,
} from '@darkpatternhunter/domain';
import { DATASET_SCHEMA_VERSION, TAXONOMY_VERSION, getCounterMeasure, asDarkPatternCategory } from '@darkpatternhunter/domain';
import type { DatasetRepository } from './repository/dataset-repository.js';
import { computeDetectionSummary } from './summary.js';

/**
 * Options for creating a dataset entry from a scan.
 */
export interface CreateDatasetEntryOptions {
  readonly url: string;
  readonly pageTitle: string;
  readonly userAgent: string;
  readonly viewportScreenshots: readonly ViewportCapture[];
  readonly detections: readonly DarkPatternDetection[];
  readonly temporalEvidence?: TemporalEvidence;
  readonly metadata?: {
    readonly agentLoop?: {
      readonly steps: readonly string[];
      readonly screenshotCount: number;
      readonly viewportCount: number;
      readonly interactionCount: number;
      readonly usedVision: boolean;
    };
    readonly researchContext?: readonly string[];
  };
  readonly thumbnail?: string;
}

/**
 * The dataset service — high-level operations on dataset entries.
 *
 * Behaviorally equivalent: legacy `datasetDB.ts` business logic
 * (storeDatasetEntry, getDatasetEntries, collectTrainingLabels, etc.).
 */
export class DatasetService {
  constructor(private readonly repository: DatasetRepository) {}

  /**
   * Create and persist a dataset entry from a scan.
   */
  async createEntry(options: CreateDatasetEntryOptions): Promise<DatasetEntry> {
    const now = new Date();
    const entry: DatasetEntry = {
      id: `dph-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
      url: options.url,
      capturedAt: now.toISOString(),
      timestampMs: now.getTime(),
      status: 'auto',
      pageTitle: options.pageTitle,
      userAgent: options.userAgent,
      thumbnail: options.thumbnail,
      viewportScreenshots: options.viewportScreenshots,
      detections: options.detections,
      temporalEvidence: options.temporalEvidence,
      metadata: {
        agentLoop: options.metadata?.agentLoop,
        researchContext: options.metadata?.researchContext ?? [],
        userAgent: options.userAgent,
        pageTitle: options.pageTitle,
      },
      summary: computeDetectionSummary(options.detections),
      schemaVersion: DATASET_SCHEMA_VERSION,
      taxonomyVersion: TAXONOMY_VERSION,
    };
    await this.repository.save(entry);
    return entry;
  }

  /**
   * Get all dataset entries.
   */
  async getAllEntries(): Promise<DatasetEntry[]> {
    return this.repository.getAll();
  }

  /**
   * Get a single entry by ID.
   */
  async getEntry(id: string): Promise<DatasetEntry | null> {
    return this.repository.get(id);
  }

  /**
   * Delete an entry.
   */
  async deleteEntry(id: string): Promise<void> {
    await this.repository.delete(id);
  }

  /**
   * Clear all entries.
   */
  async clearAll(): Promise<void> {
    await this.repository.clear();
  }

  /**
   * Get the count of entries.
   */
  async getCount(): Promise<number> {
    return this.repository.count();
  }

  /**
   * Mark an entry as verified (after human review).
   */
  async markAsVerified(id: string): Promise<void> {
    const entry = await this.repository.get(id);
    if (!entry) throw new Error(`Dataset entry not found: ${id}`);
    await this.repository.save({ ...entry, status: 'verified' });
  }

  /**
   * Collect training labels from an entry.
   *
   * Behaviorally equivalent: legacy `collectTrainingLabels(entry)` in datasetDB.ts.
   *
   * Priority: verified_labels[verified=true] → auto_labels → viewport_screenshots[].patterns → legacy patterns[].
   */
  collectTrainingLabels(entry: DatasetEntry): DatasetTrainingLabel[] {
    const labels: DatasetTrainingLabel[] = [];

    for (const d of entry.detections) {
      // Skip rejected detections.
      if (d.verificationStatus === 'rejected') continue;

      const viewportScreenshot = entry.viewportScreenshots.find(
        (v) => v.index === d.viewportIndex,
      );
      if (!viewportScreenshot) continue;

      labels.push({
        entryId: entry.id,
        url: entry.url,
        viewportIndex: d.viewportIndex,
        category: d.category,
        severity: d.severity,
        confidence: d.confidence as number,
        bbox: d.bbox,
        bboxSource: (d.bbox.source ?? 'vlm') as 'vlm' | 'dom' | 'manual',
        temporalConfirmed: d.temporalConfirmed,
        reviewNote: d.reviewNote,
        labelSource: d.verificationStatus === 'verified' ? 'verified' : 'auto',
        evidence: d.evidence,
        location: d.location,
        description: d.description,
      });
    }

    return labels;
  }

  /**
   * Collect training labels from all entries.
   */
  async collectAllTrainingLabels(): Promise<DatasetTrainingLabel[]> {
    const entries = await this.repository.getAll();
    return entries.flatMap((e) => this.collectTrainingLabels(e));
  }
}
