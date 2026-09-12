/**
 * @darkpatternhunter/dataset — UI-TARS JSONL exporter.
 *
 * Migration target: replaces `exportForUITarsFineTuning` in
 * `apps/chrome-extension/src/utils/datasetDB.ts`.
 */

import type { DatasetEntry } from '@darkpatternhunter/domain';
import { TAXONOMY_ENTRIES } from '@darkpatternhunter/domain';

/**
 * UI-TARS fine-tuning entry.
 */
export interface UITarsEntry {
  readonly image_id: number;
  readonly image: string;
  readonly annotations: readonly {
    readonly annotation_id: number;
    readonly category: string;
    readonly bbox: readonly [number, number, number, number];
    readonly confidence: number;
  }[];
}

/**
 * Export dataset entries as UI-TARS JSONL format.
 *
 * Behaviorally equivalent: legacy `exportForUITarsFineTuning`.
 *
 * One JSONL line per viewport screenshot.
 */
export function exportAsUITarsJSONL(entries: readonly DatasetEntry[]): string {
  const lines: string[] = [];
  let imageId = 1;
  let annotationId = 1;

  for (const entry of entries) {
    for (const viewport of entry.viewportScreenshots) {
      const annotations: UITarsEntry['annotations'][number][] = [];
      const viewportDetections = entry.detections.filter(
        (d) => d.viewportIndex === viewport.index,
      );
      for (const det of viewportDetections) {
        annotations.push({
          annotation_id: annotationId++,
          category: det.category,
          bbox: [det.bbox.x, det.bbox.y, det.bbox.width, det.bbox.height],
          confidence: det.confidence as number,
        });
      }
      const entry_line: UITarsEntry = {
        image_id: imageId++,
        image: `${entry.id}/viewport_${viewport.index}.png`,
        annotations,
      };
      lines.push(JSON.stringify(entry_line));
    }
  }

  return lines.join('\n');
}
