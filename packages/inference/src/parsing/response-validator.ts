/**
 * @darkpatternhunter/inference — Response validator (validateAutoLabel).
 *
 * Behaviorally equivalent: legacy `validateAutoLabel()` from
 * `apps/chrome-extension/src/utils/autoLabeling.ts`.
 *
 * Applies bbox heuristics:
 *   1. Detect 0–1000 normalized when image > 1200px (Qwen2.5-VL / LLaVA pattern).
 *      - If width > x && height > y → interpret as [xmin, ymin, xmax, ymax]
 *        normalized 0–1000 and convert.
 *      - Otherwise interpret as [x, y, width, height] normalized 0–1000.
 *   2. Detect [xmin, ymin, xmax, ymax] in pixel space when width > imgWidth*0.5
 *      AND width <= imgWidth AND height <= imgHeight.
 *   3. Clamp to image bounds; enforce min 10px width/height.
 *   4. Confidence filter: reject < 0.5.
 *
 * Also normalizes category via `ALTERNATE_LABEL_MAP` from `@darkpatternhunter/domain`.
 */

import {
  ALTERNATE_LABEL_MAP,
  DARK_PATTERN_TAXONOMY,
  asDetectionConfidence,
  asDarkPatternCategory,
  isDarkPatternCategory,
  type BoundingBox,
  type DarkPatternCategory,
  type DetectionConfidence,
  type DetectionSeverity,
  bboxFromXYWH,
} from '@darkpatternhunter/domain';
import type { RawDetection, ValidatedDetection } from '../inference-response.js';
import type { BboxSpace } from '../inference-request.js';

/**
 * Normalize a raw category string to a canonical DarkPatternCategory.
 *
 * Behaviorally equivalent: legacy `normalizeCategory()` in autoLabeling.ts.
 *
 * Strategy:
 *   1. Trim, lowercase.
 *   2. Direct match against `DARK_PATTERN_TAXONOMY`.
 *   3. Match against `ALTERNATE_LABEL_MAP` (e.g. "scarcity" → "Scarcity & Popularity").
 *   4. Return `null` if no match.
 */
export function normalizeCategory(raw: string | undefined | null): DarkPatternCategory | null {
  if (!raw) return null;
  const v = raw.trim();
  if (!v || v.toLowerCase() === 'none') return null;

  // 1. Direct match (case-insensitive).
  const direct = DARK_PATTERN_TAXONOMY.find((cat) => cat.toLowerCase() === v.toLowerCase());
  if (direct) return asDarkPatternCategory(direct);

  // 2. Alternate label map (case-insensitive).
  const mapped = ALTERNATE_LABEL_MAP[v.toLowerCase()];
  if (mapped) return mapped;

  return null;
}

/**
 * Map a model-supplied `element_hint` to a human-readable location string.
 *
 * Behaviorally equivalent: legacy `elementHintToLocation()` in autoLabeling.ts.
 */
export function elementHintToLocation(hint: string | undefined | null): string {
  if (!hint) return '';
  const h = hint.trim().toLowerCase();
  const map: Record<string, string> = {
    button: 'Clickable CTA / button area',
    text: 'Inline text, label, or paragraph',
    badge: 'Small badge, chip, or highlight',
    banner: 'Banner, strip, or wide promotional block',
  };
  return map[h] || `UI region: ${hint}`;
}

/**
 * The minimum width/height (in pixels) for a validated bbox.
 *
 * Behaviorally equivalent: legacy `Math.max(10, ...)` clamp.
 */
export const MIN_BBOX_DIMENSION = 10;

/**
 * The image-size threshold above which 0–1000 normalized coords are detected.
 *
 * Behaviorally equivalent: legacy `imgWidth > 1200 || imgHeight > 1200` check.
 */
export const NORMALIZED_DETECTION_THRESHOLD = 1200;

/**
 * The minimum confidence for a detection to pass validation.
 *
 * Behaviorally equivalent: legacy `if (confidence < 0.5) return null`.
 */
export const MIN_CONFIDENCE = 0.5;

/**
 * Validate a raw VLM detection, applying bbox heuristics and confidence filtering.
 *
 * Behaviorally equivalent: legacy `validateAutoLabel()`.
 *
 * @param label - The raw detection from the VLM.
 * @param modelName - The model name (for tagging).
 * @param imgWidth - Screenshot pixel width.
 * @param imgHeight - Screenshot pixel height.
 * @returns A `ValidatedDetection`, or `null` if the detection is rejected.
 */
export function validateAutoLabel(
  label: RawDetection,
  modelName: string,
  imgWidth: number = 1920,
  imgHeight: number = 1080,
  bboxSpace: BboxSpace = 'auto',
): ValidatedDetection | null {
  // Validate category (some models return "type" instead of "category").
  const categoryRaw = label.category ?? label.type;
  const normalizedCategory = normalizeCategory(categoryRaw);
  const validCategory = normalizedCategory
    ? DARK_PATTERN_TAXONOMY.find((cat) => cat.toLowerCase() === normalizedCategory.toLowerCase())
    : null;

  if (!validCategory) {
    return null;
  }

  // BBox is optional in strict schemas; keep as text-only label when missing.
  const hasValidBbox = Array.isArray(label.bbox) && label.bbox.length === 4;
  let x = 0;
  let y = 0;
  let width = 0;
  let height = 0;
  if (hasValidBbox) {
    [x, y, width, height] = label.bbox as [number, number, number, number];
  }

  if (hasValidBbox) {
    if (bboxSpace === 'normalized01000') {
      // The prompt explicitly required [x1, y1, x2, y2] in 0–1000 space
      // (Live Guard). Always convert; skip the size-based heuristics.
      const xmin = (x / 1000) * imgWidth;
      const ymin = (y / 1000) * imgHeight;
      const xmax = (width / 1000) * imgWidth;
      const ymax = (height / 1000) * imgHeight;
      x = xmin;
      y = ymin;
      width = Math.max(0, xmax - xmin);
      height = Math.max(0, ymax - ymin);
    } else if (bboxSpace === 'pixelXYWH') {
      // The prompt explicitly required [x, y, width, height] in image pixels.
      // Take it as-is: the size-based heuristics below misfire on ordinary
      // screenshots (e.g. on a 1280px-wide image every pixel box with values
      // ≤ 1000 looks "normalized" and gets rescaled).
    } else {
    // ── Heuristic 1: Normalized [ymin, xmin, ymax, xmax] or [x, y, w, h] from 0–1000 ──
    // (Qwen2.5-VL / LLaVA pattern).
    const allUnder1000 = x <= 1000 && y <= 1000 && width <= 1000 && height <= 1000;
    if (allUnder1000 && (imgWidth > NORMALIZED_DETECTION_THRESHOLD || imgHeight > NORMALIZED_DETECTION_THRESHOLD)) {
      if (width > x && height > y) {
        // [xmin, ymin, xmax, ymax] normalized to 1000.
        const xmin = (x / 1000) * imgWidth;
        const ymin = (y / 1000) * imgHeight;
        const xmax = (width / 1000) * imgWidth;
        const ymax = (height / 1000) * imgHeight;
        x = xmin;
        y = ymin;
        width = xmax - xmin;
        height = ymax - ymin;
      } else {
        // [x, y, width, height] normalized to 1000.
        x = (x / 1000) * imgWidth;
        y = (y / 1000) * imgHeight;
        width = (width / 1000) * imgWidth;
        height = (height / 1000) * imgHeight;
      }
    }

    // ── Heuristic 2: Absolute pixels formatted as [xmin, ymin, xmax, ymax] ──
    // If 'width' looks like an xmax coordinate (larger than half the image),
    // and width > x (i.e., the second coord is to the right of the first),
    // interpret as [xmin, ymin, xmax, ymax] in pixel space.
    if (width > x && height > y && width > imgWidth * 0.5 && x > 0) {
      if (width <= imgWidth && height <= imgHeight) {
        const xmax = width;
        const ymax = height;
        width = xmax - x;
        height = ymax - y;
      }
    }
    }

    // ── Final sanity limits ──
    x = Math.max(0, x);
    y = Math.max(0, y);
    width = Math.max(MIN_BBOX_DIMENSION, Math.min(width, imgWidth - x));
    height = Math.max(MIN_BBOX_DIMENSION, Math.min(height, imgHeight - y));

    if (width <= 0 || height <= 0) {
      return null;
    }
  }

  // Validate confidence.
  const confidenceRaw = Math.max(0, Math.min(1, label.confidence ?? label.modelConfidence ?? 0));
  if (confidenceRaw < MIN_CONFIDENCE) {
    return null;
  }
  const confidence = asDetectionConfidence(confidenceRaw);

  // Build evidence / location / description with fallbacks.
  const evidenceStr = (label.evidence ?? '').trim();
  const descRaw = (label.description ?? '').trim();
  const locRaw = (label.location ?? '').trim();
  const hint = label.element_hint;
  const location =
    locRaw ||
    elementHintToLocation(typeof hint === 'string' ? hint : null) ||
    (evidenceStr ? 'Region containing the quoted evidence (see Evidence)' : 'Visible in this viewport');
  const description =
    descRaw ||
    (evidenceStr
      ? `${validCategory}: manipulative copy shown in the UI — "${evidenceStr.length > 220 ? `${evidenceStr.slice(0, 220)}…` : evidenceStr}"`
      : `${validCategory}: detected from visible UI (see category and evidence).`);

  const severity: DetectionSeverity = label.severity || 'medium';

  // Build the bbox (use bboxFromXYWH from domain — clamps x/y to 0).
  const bbox: BoundingBox = hasValidBbox
    ? bboxFromXYWH(x, y, width, height)
    : bboxFromXYWH(0, 0, 0, 0);

  return {
    category: asDarkPatternCategory(validCategory),
    bbox,
    confidence,
    severity,
    evidence: evidenceStr || '',
    location,
    description,
    counterMeasure: label.counterMeasure,
    hasBbox: hasValidBbox,
  };
}

/**
 * Validate a list of raw detections.
 *
 * Returns only the detections that passed validation (in their original order).
 */
export function validateAutoLabels(
  labels: readonly RawDetection[],
  modelName: string,
  imgWidth: number = 1920,
  imgHeight: number = 1080,
  bboxSpace: BboxSpace = 'auto',
): readonly ValidatedDetection[] {
  const out: ValidatedDetection[] = [];
  for (const label of labels) {
    const v = validateAutoLabel(label, modelName, imgWidth, imgHeight, bboxSpace);
    if (v) out.push(v);
  }
  return out;
}

/**
 * Type guard: is this confidence above the minimum threshold?
 *
 * Useful for callers that want to check without running full validation.
 */
export function isConfidenceAcceptable(confidence: number): confidence is DetectionConfidence {
  return confidence >= MIN_CONFIDENCE && confidence <= 1;
}
