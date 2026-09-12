/**
 * @darkpatternhunter/dataset — YOLO exporter.
 *
 * Migration target: replaces `exportAsYOLO` in
 * `apps/chrome-extension/src/utils/cocoYoloExport.ts`.
 */

import type { DatasetEntry } from '@darkpatternhunter/domain';
import { TAXONOMY_ENTRIES, bboxToYolo } from '@darkpatternhunter/domain';

/**
 * YOLO export result — one label file per image.
 */
export interface YOLOExport {
  /** Map of `images/<name>.png` → label lines (one per detection). */
  readonly labelsByImage: Readonly<Record<string, readonly string[]>>;
  /** The `classes.txt` content. */
  readonly classesFile: string;
  /** The `data.yaml` content. */
  readonly dataYaml: string;
}

/**
 * Export dataset entries as YOLO format.
 *
 * Behaviorally equivalent: legacy `exportAsYOLO`.
 *
 * YOLO label format: `class_id cx cy w h` (all normalized 0-1).
 */
export function exportAsYOLO(entries: readonly DatasetEntry[]): YOLOExport {
  const labelsByImage: Record<string, string[]> = {};

  for (const entry of entries) {
    for (const viewport of entry.viewportScreenshots) {
      const imageName = `${entry.id}_viewport_${viewport.index}.png`;
      const labelLines: string[] = [];

      const viewportDetections = entry.detections.filter(
        (d) => d.viewportIndex === viewport.index,
      );
      for (const det of viewportDetections) {
        const category = TAXONOMY_ENTRIES.find((e) => e.label === det.category);
        if (!category) continue;
        const yolo = bboxToYolo(
          det.bbox,
          viewport.size.width,
          viewport.size.height,
        );
        // Validate normalized values are in [0, 1].
        if (
          yolo.cx < 0 || yolo.cx > 1 ||
          yolo.cy < 0 || yolo.cy > 1 ||
          yolo.w < 0 || yolo.w > 1 ||
          yolo.h < 0 || yolo.h > 1
        ) {
          continue; // Skip out-of-range.
        }
        labelLines.push(
          `${category.id} ${yolo.cx.toFixed(6)} ${yolo.cy.toFixed(6)} ${yolo.w.toFixed(6)} ${yolo.h.toFixed(6)}`,
        );
      }

      labelsByImage[imageName] = labelLines;
    }
  }

  const classesFile = TAXONOMY_ENTRIES.map((e) => e.label).join('\n');
  const dataYaml = [
    `path: ./datasets/dark_patterns`,
    `train: train/images`,
    `val: val/images`,
    `test: test/images`,
    `nc: ${TAXONOMY_ENTRIES.length}`,
    `names:`,
    ...TAXONOMY_ENTRIES.map((e) => `  ${e.id - 1}: ${e.label}`),
  ].join('\n');

  return { labelsByImage, classesFile, dataYaml };
}
