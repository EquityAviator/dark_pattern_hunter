/**
 * @darkpatternhunter/dataset — JSON / JSONL exporters.
 *
 * Migration target: replaces `exportDatasetAsJSON`, `exportDatasetAsJSONL`,
 * `exportTextDatasetAsJSONL` in `apps/chrome-extension/src/utils/datasetDB.ts`.
 */

import type { DatasetEntry, DatasetTrainingLabel } from '@darkpatternhunter/domain';

/**
 * Export dataset entries as a single JSON array.
 */
export function exportAsJSON(entries: readonly DatasetEntry[]): string {
  return JSON.stringify(entries, null, 2);
}

/**
 * Export dataset entries as JSONL (one JSON object per line).
 */
export function exportAsJSONL(entries: readonly DatasetEntry[]): string {
  return entries.map((e) => JSON.stringify(e)).join('\n');
}

/**
 * Export training labels as JSONL.
 *
 * Behaviorally equivalent: legacy `exportDatasetAsJSONL` (labels, not entries).
 */
export function exportTrainingLabelsAsJSONL(labels: readonly DatasetTrainingLabel[]): string {
  return labels.map((l) => JSON.stringify(l)).join('\n');
}

/**
 * Export training labels as a single JSON array.
 */
export function exportTrainingLabelsAsJSON(labels: readonly DatasetTrainingLabel[]): string {
  return JSON.stringify(labels, null, 2);
}

/**
 * Export entries in the `dph-training-v1` schema format.
 *
 * Behaviorally equivalent: legacy `exportDatasetAsTrainingJSON`.
 */
export function exportAsTrainingJSON(entries: readonly DatasetEntry[]): string {
  const trainingData = entries.map((entry) => ({
    entry_id: entry.id,
    url: entry.url,
    captured_at: entry.capturedAt,
    schema_version: entry.schemaVersion,
    taxonomy_version: entry.taxonomyVersion,
    viewports: entry.viewportScreenshots.map((v) => ({
      index: v.index,
      scroll_y: v.scrollY,
      width: v.size.width,
      height: v.size.height,
      phase: v.phase,
      step_label: v.stepLabel,
    })),
    labels: entry.detections.map((d) => ({
      category: d.category,
      severity: d.severity,
      confidence: d.confidence,
      bbox: [d.bbox.x, d.bbox.y, d.bbox.width, d.bbox.height],
      bbox_source: d.bbox.source,
      evidence: d.evidence,
      location: d.location,
      description: d.description,
      viewport_index: d.viewportIndex,
      verification_status: d.verificationStatus,
      temporal_confirmed: d.temporalConfirmed,
    })),
  }));
  return JSON.stringify(
    {
      schema: 'dph-training-v1',
      version: '1.0',
      exported_at: new Date().toISOString(),
      entries: trainingData,
    },
    null,
    2,
  );
}
