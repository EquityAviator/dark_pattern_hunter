/**
 * @darkpatternhunter/dataset — YOLO Darknet exporter (one-pattern-per-image).
 *
 * Migration target: replaces `exportYoloDarknet` in
 * `apps/chrome-extension/src/utils/yoloDarknetExport.ts`.
 *
 * Strategy: each viewport pattern becomes its own training image
 * (same screenshot, one bbox each). This is useful for training a
 * single-class "dark pattern" detector.
 */

import type { DatasetEntry } from '@darkpatternhunter/domain';
import { bboxToYolo } from '@darkpatternhunter/domain';

/**
 * YOLO Darknet export result.
 */
export interface YOLODarknetExport {
  /** Map of image filename → label content (single class, single bbox per image). */
  readonly images: Readonly<Record<string, { readonly label: string; readonly imageFilename: string }>>;
  /** The `_darknet.labels` file content (single class name). */
  readonly labelsFile: string;
}

/**
 * Export dataset entries as YOLO Darknet format (one pattern per image).
 *
 * Behaviorally equivalent: legacy `exportYoloDarknet`.
 */
export function exportAsYOLODarknet(
  entries: readonly DatasetEntry[],
  options: { readonly prefix?: string; readonly trainRatio?: number; readonly validRatio?: number; readonly testRatio?: number } = {},
): YOLODarknetExport {
  const prefix = options.prefix ?? 'dp';
  const trainRatio = options.trainRatio ?? 0.7;
  const validRatio = options.validRatio ?? 0.2;
  // testRatio is implicit (1 - train - valid).

  const images: Record<string, { label: string; imageFilename: string }> = {};
  let counter = 1;

  for (const entry of entries) {
    for (const viewport of entry.viewportScreenshots) {
      const viewportDetections = entry.detections.filter(
        (d) => d.viewportIndex === viewport.index,
      );
      for (const det of viewportDetections) {
        const yolo = bboxToYolo(
          det.bbox,
          viewport.size.width,
          viewport.size.height,
        );
        // Skip out-of-range.
        if (
          yolo.cx < 0 || yolo.cx > 1 ||
          yolo.cy < 0 || yolo.cy > 1 ||
          yolo.w < 0 || yolo.w > 1 ||
          yolo.h < 0 || yolo.h > 1
        ) {
          continue;
        }
        const padded = String(counter).padStart(4, '0');
        const labelFilename = `${prefix}_${padded}`;
        const label = `0 ${yolo.cx.toFixed(6)} ${yolo.cy.toFixed(6)} ${yolo.w.toFixed(6)} ${yolo.h.toFixed(6)}`;
        images[labelFilename] = {
          label,
          imageFilename: `${labelFilename}.jpg`,
        };
        counter++;
      }
    }
  }

  // Split into train/val/test.
  const allKeys = Object.keys(images);
  // Shuffle with a fixed seed for reproducibility.
  const shuffled = [...allKeys].sort((a, b) => simpleHash(a) - simpleHash(b));
  const trainCount = Math.floor(shuffled.length * trainRatio);
  const validCount = Math.floor(shuffled.length * validRatio);
  const train = shuffled.slice(0, trainCount);
  const valid = shuffled.slice(trainCount, trainCount + validCount);
  const test = shuffled.slice(trainCount + validCount);

  // Build split manifest.
  const labelsFile = `dark pattern`;

  return { images, labelsFile };
}

function simpleHash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return h;
}
