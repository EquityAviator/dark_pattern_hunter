/**
 * Auto-Labeling Engine — DPH-native.
 *
 * Replaces the legacy Midscene-based auto-labeling module. All VLM calls now
 * go through `@darkpatternhunter/inference` (provider factory + prompt
 * variants + sanitization + rate limiting + bbox validation live there).
 *
 * Kept exports (same shapes as before):
 *   - isImageSupportError      — vision-fallback trigger
 *   - autoLabelDOMOnly         — text-only labeling (prompt variant 'dom-only')
 *   - autoLabelScreenshot      — vision labeling (prompt variant 'viewport')
 *   - aggregateMultiModelLabels — ensemble voting over label sets
 *   - filterByConfidence       — high/medium/low bucketing
 */

import { getDebug } from '@darkpatternhunter/configuration';
import { createInferenceService } from '@darkpatternhunter/inference';
import type { ValidatedDetection } from '@darkpatternhunter/inference';
import { TAXONOMY_ENTRIES } from '@darkpatternhunter/domain';
import type { AutoLabel } from './datasetDB';
import { getActiveModelConfig } from '@darkpatternhunter/configuration';
import { getImageDimensions } from './coordinateUtils';

const debug = getDebug('auto-labeling');

/**
 * Detect if an error is a vision/image-not-supported error from a local model.
 */
export function isImageSupportError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes('failed to process image') ||
    msg.includes('does not support image') ||
    msg.includes('image_url') ||
    msg.includes('multimodal') ||
    msg.includes('vision')
  );
}

/** Map a validated inference detection into the dataset AutoLabel shape. */
export function validatedToAutoLabel(
  vd: ValidatedDetection,
  modelName: string,
  viewportIndex?: number,
): AutoLabel {
  return {
    category: vd.category,
    bbox: [vd.bbox.x, vd.bbox.y, vd.bbox.width, vd.bbox.height],
    confidence: vd.confidence as number,
    model: modelName,
    description: vd.description,
    severity: vd.severity,
    location: vd.location,
    evidence: vd.evidence,
    viewportIndex,
    bboxSource: vd.hasBbox ? 'vlm' : 'vlm',
  };
}

/**
 * DOM-only analysis — for models that don't support vision/images (e.g. local
 * LLMs). Patterns are returned without bboxes (bbox = [0,0,0,0]).
 */
export async function autoLabelDOMOnly(
  dom: string,
  url?: string,
): Promise<AutoLabel[]> {
  const modelConfig = await getActiveModelConfig();
  if (!modelConfig || !modelConfig.modelName) throw new Error('AI model not configured');

  debug(`DOM-only labeling with model: ${modelConfig.modelName}`);

  const service = createInferenceService({ ...modelConfig, supportsImages: false });
  const response = await service.detect({
    screenshot: '',
    dom,
    url,
    viewportIndex: 0,
    imageWidth: 0,
    imageHeight: 0,
    language: 'english',
    promptVariant: 'dom-only',
    taxonomy: TAXONOMY_ENTRIES,
    scanSessionId: `dom-only-${Date.now()}`,
    modelConfig: { ...modelConfig, supportsImages: false },
  });

  return response.detections.map((vd) =>
    validatedToAutoLabel(vd, response.usage.modelName),
  );
}

/**
 * Vision auto-labeling for a single viewport screenshot.
 *
 * Behaviorally equivalent: legacy `autoLabelScreenshot(screenshot, dom, url)`,
 * but the prompt, sanitization, rate limiting, bbox heuristics, and category
 * normalization all live in `@darkpatternhunter/inference` now.
 */
export async function autoLabelScreenshot(
  screenshot: string,
  dom: string,
  url?: string,
  viewportIndex?: number,
): Promise<AutoLabel[]> {
  const modelConfig = await getActiveModelConfig();
  if (!modelConfig || !modelConfig.modelName) throw new Error('AI model not configured');

  const dims = await getImageDimensions(screenshot);
  const service = createInferenceService(modelConfig);
  const response = await service.detect({
    screenshot,
    dom,
    url,
    viewportIndex: viewportIndex ?? 0,
    imageWidth: dims.width,
    imageHeight: dims.height,
    language: 'english',
    promptVariant: 'viewport',
    bboxSpace: 'pixelXYWH',
    taxonomy: TAXONOMY_ENTRIES,
    scanSessionId: `viewport-${Date.now()}`,
    modelConfig,
  });

  return response.detections.map((vd) =>
    validatedToAutoLabel(vd, response.usage.modelName, viewportIndex),
  );
}

/**
 * Multi-model ensemble aggregation: cluster by category + IoU, average boxes,
 * boost confidence when models agree.
 */
export function aggregateMultiModelLabels(
  labelSets: AutoLabel[][],
  iouThreshold = 0.5,
): AutoLabel[] {
  if (labelSets.length === 0) return [];
  if (labelSets.length === 1) return labelSets[0];

  debug(`Aggregating labels from ${labelSets.length} models`);

  const allLabels: Array<AutoLabel & { modelIndex: number }> = [];
  labelSets.forEach((labels, modelIdx) => {
    labels.forEach((label) => {
      allLabels.push({ ...label, modelIndex: modelIdx });
    });
  });

  const byCategory = new Map<string, typeof allLabels>();
  allLabels.forEach((label) => {
    const key = label.category;
    if (!byCategory.has(key)) {
      byCategory.set(key, []);
    }
    byCategory.get(key)!.push(label);
  });

  const aggregated: AutoLabel[] = [];

  byCategory.forEach((labels) => {
    labels.sort((a, b) => b.confidence - a.confidence);

    const clusters: Array<typeof allLabels> = [];
    labels.forEach((label) => {
      let assigned = false;
      for (const cluster of clusters) {
        const overlaps = cluster.some((clusterLabel) => {
          const iou = calculateIoU(label.bbox, clusterLabel.bbox);
          return iou >= iouThreshold;
        });
        if (overlaps) {
          cluster.push(label);
          assigned = true;
          break;
        }
      }
      if (!assigned) {
        clusters.push([label]);
      }
    });

    clusters.forEach((cluster) => {
      if (cluster.length === 1) {
        const { modelIndex, ...label } = cluster[0];
        aggregated.push(label);
      } else {
        const avgBbox = averageBbox(cluster.map((l) => l.bbox));
        const avgConfidence =
          cluster.reduce((sum, l) => sum + l.confidence, 0) / cluster.length;
        const models = [...new Set(cluster.map((l) => l.model))].join(',');
        aggregated.push({
          category: cluster[0].category,
          bbox: avgBbox,
          confidence: Math.min(1, avgConfidence * 1.1),
          model: `voting:${models}`,
          description: cluster[0].description,
          severity: cluster[0].severity,
          location: cluster[0].location,
          evidence: cluster[0].evidence,
        });
      }
    });
  });

  debug(`Aggregated to ${aggregated.length} labels`);
  return aggregated;
}

/** Calculate Intersection over Union (IoU) for two [x, y, w, h] boxes. */
function calculateIoU(
  bbox1: [number, number, number, number],
  bbox2: [number, number, number, number],
): number {
  const [x1, y1, w1, h1] = bbox1;
  const [x2, y2, w2, h2] = bbox2;

  const x1End = x1 + w1;
  const y1End = y1 + h1;
  const x2End = x2 + w2;
  const y2End = y2 + h2;

  const interX = Math.max(0, Math.min(x1End, x2End) - Math.max(x1, x2));
  const interY = Math.max(0, Math.min(y1End, y2End) - Math.max(y1, y2));
  const interArea = interX * interY;

  const area1 = w1 * h1;
  const area2 = w2 * h2;
  const unionArea = area1 + area2 - interArea;

  return unionArea > 0 ? interArea / unionArea : 0;
}

/** Average multiple [x, y, w, h] bounding boxes. */
function averageBbox(
  bboxes: Array<[number, number, number, number]>,
): [number, number, number, number] {
  const n = bboxes.length;
  const sumX = bboxes.reduce((sum, [x]) => sum + x, 0);
  const sumY = bboxes.reduce((sum, [, y]) => sum + y, 0);
  const sumW = bboxes.reduce((sum, [, , w]) => sum + w, 0);
  const sumH = bboxes.reduce((sum, [, , , h]) => sum + h, 0);

  return [
    Math.round(sumX / n),
    Math.round(sumY / n),
    Math.round(sumW / n),
    Math.round(sumH / n),
  ];
}

/**
 * Confidence filtering: Categorize labels by confidence
 */
export interface ConfidenceFilterResult {
  high: AutoLabel[]; // confidence > 0.75
  medium: AutoLabel[]; // 0.5 <= confidence <= 0.75
  low: AutoLabel[]; // confidence < 0.5 (discard)
}

export function filterByConfidence(labels: AutoLabel[]): ConfidenceFilterResult {
  const result: ConfidenceFilterResult = {
    high: [],
    medium: [],
    low: [],
  };

  labels.forEach((label) => {
    if (label.confidence > 0.75) {
      result.high.push(label);
    } else if (label.confidence >= 0.5) {
      result.medium.push(label);
    } else {
      result.low.push(label);
    }
  });

  return result;
}
