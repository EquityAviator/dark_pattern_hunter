/**
 * @darkpatternhunter/dataset — COCO exporter.
 *
 * Migration target: replaces `exportAsCOCO` in
 * `apps/chrome-extension/src/utils/cocoYoloExport.ts`.
 */

import type { DatasetEntry, DarkPatternDetection } from '@darkpatternhunter/domain';
import { TAXONOMY_ENTRIES } from '@darkpatternhunter/domain';

/**
 * COCO category entry.
 */
export interface COCOCategory {
  readonly id: number;
  readonly name: string;
  readonly supercategory: string;
}

/**
 * COCO image entry.
 */
export interface COCOImage {
  readonly id: number;
  readonly file_name: string;
  readonly width: number;
  readonly height: number;
}

/**
 * COCO annotation entry.
 */
export interface COCOAnnotation {
  readonly id: number;
  readonly image_id: number;
  readonly category_id: number;
  readonly bbox: readonly [number, number, number, number];
  readonly area: number;
  readonly iscrowd: 0;
  readonly score?: number;
}

/**
 * COCO export result.
 */
export interface COCOExport {
  readonly images: readonly COCOImage[];
  readonly annotations: readonly COCOAnnotation[];
  readonly categories: readonly COCOCategory[];
}

/**
 * Export dataset entries as a COCO-format object.
 *
 * Behaviorally equivalent: legacy `exportAsCOCO`.
 *
 * One annotation per detection. Viewport screenshots are the image units.
 */
export function exportAsCOCO(entries: readonly DatasetEntry[]): COCOExport {
  const categories: COCOCategory[] = TAXONOMY_ENTRIES.map((e) => ({
    id: e.id,
    name: e.label,
    supercategory: 'dark_pattern',
  }));

  const images: COCOImage[] = [];
  const annotations: COCOAnnotation[] = [];
  let imageId = 1;
  let annotationId = 1;

  for (const entry of entries) {
    for (const viewport of entry.viewportScreenshots) {
      const currentImageId = imageId++;
      images.push({
        id: currentImageId,
        file_name: `${entry.id}/viewport_${viewport.index}.png`,
        width: viewport.size.width,
        height: viewport.size.height,
      });

      const viewportDetections = entry.detections.filter(
        (d) => d.viewportIndex === viewport.index,
      );
      for (const det of viewportDetections) {
        const category = categories.find((c) => c.name === det.category);
        if (!category) continue;
        annotations.push({
          id: annotationId++,
          image_id: currentImageId,
          category_id: category.id,
          bbox: [det.bbox.x, det.bbox.y, det.bbox.width, det.bbox.height],
          area: det.bbox.width * det.bbox.height,
          iscrowd: 0,
          score: det.confidence as number,
        });
      }
    }
  }

  return { images, annotations, categories };
}

/**
 * Serialize COCO export to JSON.
 */
export function exportAsCOCOJSON(entries: readonly DatasetEntry[]): string {
  return JSON.stringify(exportAsCOCO(entries), null, 2);
}
