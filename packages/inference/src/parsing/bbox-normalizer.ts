/**
 * @darkpatternhunter/inference — Bbox normalizer (adaptBbox).
 *
 * Behaviorally equivalent: legacy `adaptBbox()`, `adaptQwenBbox()`,
 * `adaptDoubaoBbox()`, `adaptGeminiBbox()`, and `normalized01000()`
 * from `packages/core/src/ai-model/common.ts`.
 *
 * Equivalence tests are in `tests/bbox-normalizer.test.ts`.
 *
 * Notes on equivalence:
 *   - The legacy `adaptBbox()` returned a 4-tuple `[x1, y1, x2, y2]` and
 *     applied `rightLimit`/`bottomLimit` clamping. We preserve this behavior
 *     exactly. The `BoundingBox` domain type is `[x, y, width, height]`, so
 *     callers can convert via `bboxFromTwoCornerPixels()`.
 *   - The legacy `defaultBboxSize` (20px) is preserved for short bboxes.
 */

import type { VLMode } from '@darkpatternhunter/configuration';

/**
 * The default bbox size (in pixels) used when the model returns a center
 * point or a short tuple.
 *
 * Behaviorally equivalent: legacy `defaultBboxSize = 20` in common.ts.
 */
export const DEFAULT_BBOX_SIZE = 20; // must be even number

/**
 * Adapt a Qwen-VL bbox.
 *
 * Behaviorally equivalent: legacy `adaptQwenBbox()`.
 *
 * Qwen-VL returns `[x1, y1, x2, y2]` (pixel coords). If the model returns a
 * short tuple (length < 2), throw. If length < 4, pad with default-size offsets.
 *
 * @returns `[x1, y1, x2, y2]` (rounded pixel coords).
 */
export function adaptQwenBbox(bbox: readonly number[]): [number, number, number, number] {
  if (bbox.length < 2) {
    throw new Error(`invalid bbox data for qwen-vl mode: ${JSON.stringify(bbox)}`);
  }
  return [
    Math.round(bbox[0]),
    Math.round(bbox[1]),
    typeof bbox[2] === 'number'
      ? Math.round(bbox[2])
      : Math.round(bbox[0] + DEFAULT_BBOX_SIZE),
    typeof bbox[3] === 'number'
      ? Math.round(bbox[3])
      : Math.round(bbox[1] + DEFAULT_BBOX_SIZE),
  ];
}

/**
 * Normalize a bbox from 0–1000 scale to pixel coords.
 *
 * Behaviorally equivalent: legacy `normalized01000()`.
 *
 * Input: `[x1, y1, x2, y2]` in 0–1000 normalized coords.
 * Output: `[x1, y1, x2, y2]` in pixel coords.
 */
export function normalized01000(
  bbox: readonly number[],
  width: number,
  height: number,
): [number, number, number, number] {
  return [
    Math.round((bbox[0] * width) / 1000),
    Math.round((bbox[1] * height) / 1000),
    Math.round((bbox[2] * width) / 1000),
    Math.round((bbox[3] * height) / 1000),
  ];
}

/**
 * Adapt a Gemini bbox.
 *
 * Behaviorally equivalent: legacy `adaptGeminiBbox()`.
 *
 * Gemini returns `[y1, x1, y2, x2]` in 0–1000 normalized coords (note the
 * y-first order). This function swaps to `[x1, y1, x2, y2]` in pixel coords.
 */
export function adaptGeminiBbox(
  bbox: readonly number[],
  width: number,
  height: number,
): [number, number, number, number] {
  const left = Math.round((bbox[1] * width) / 1000);
  const top = Math.round((bbox[0] * height) / 1000);
  const right = Math.round((bbox[3] * width) / 1000);
  const bottom = Math.round((bbox[2] * height) / 1000);
  return [left, top, right, bottom];
}

/**
 * Adapt a Doubao-Vision bbox.
 *
 * Behaviorally equivalent: legacy `adaptDoubaoBbox()`.
 *
 * Doubao returns bbox in a variety of formats:
 *   - string `"940 445 969 490"` (space-separated, 0–1000 normalized)
 *   - array of strings with commas/spaces: `["940,445", "969,490"]`
 *   - array of numbers (4, 5, 6, 7, or 8 elements)
 *
 * For length 4 or 5: treat as `[x1, y1, x2, y2]` normalized 0–1000.
 * For length 6, 2, 3, 7: treat as a center point, expand to default size.
 * For length 8: treat as a polygon, use [0], [1], [4], [5] as the corners.
 *
 * @returns `[x1, y1, x2, y2]` in pixel coords.
 */
export function adaptDoubaoBbox(
  bbox: readonly number[] | readonly string[] | string,
  width: number,
  height: number,
): [number, number, number, number] {
  if (width <= 0 || height <= 0) {
    throw new Error('width and height must be greater than 0 in doubao mode');
  }

  // String format: "940 445 969 490"
  if (typeof bbox === 'string') {
    const trimmed = bbox.trim();
    if (!/^(\d+)\s(\d+)\s(\d+)\s(\d+)$/.test(trimmed)) {
      throw new Error(`invalid bbox data string for doubao-vision mode: ${bbox}`);
    }
    const splitted = trimmed.split(' ');
    if (splitted.length === 4) {
      return [
        Math.round((Number(splitted[0]) * width) / 1000),
        Math.round((Number(splitted[1]) * height) / 1000),
        Math.round((Number(splitted[2]) * width) / 1000),
        Math.round((Number(splitted[3]) * height) / 1000),
      ];
    }
    throw new Error(`invalid bbox data string for doubao-vision mode: ${bbox}`);
  }

  // Unwrap nested arrays (Doubao sometimes wraps in [[...]]).
  let bboxArr: readonly (string | number)[] = bbox;
  if (Array.isArray(bboxArr) && Array.isArray(bboxArr[0])) {
    bboxArr = bboxArr[0] as readonly (string | number)[];
  }

  // Parse string elements that may contain commas or spaces.
  let bboxList: number[] = [];
  if (Array.isArray(bboxArr) && typeof bboxArr[0] === 'string') {
    const tempList: number[] = [];
    (bboxArr as readonly string[]).forEach((item) => {
      if (typeof item === 'string' && item.includes(',')) {
        const [x, y] = item.split(',');
        tempList.push(Number(x.trim()), Number(y.trim()));
      } else if (typeof item === 'string' && item.includes(' ')) {
        const [x, y] = item.split(' ');
        tempList.push(Number(x.trim()), Number(y.trim()));
      } else {
        tempList.push(Number(item));
      }
    });
    bboxList = tempList;
  } else {
    bboxList = bboxArr as readonly number[] as number[];
  }

  // Length 4 or 5: treat as [x1, y1, x2, y2] (+ optional confidence).
  if (bboxList.length === 4 || bboxList.length === 5) {
    return [
      Math.round((bboxList[0] * width) / 1000),
      Math.round((bboxList[1] * height) / 1000),
      Math.round((bboxList[2] * width) / 1000),
      Math.round((bboxList[3] * height) / 1000),
    ];
  }

  // Length 2, 3, 6, 7: treat as a center point, expand to default size.
  if (bboxList.length === 6 || bboxList.length === 2 || bboxList.length === 3 || bboxList.length === 7) {
    return [
      Math.max(0, Math.round((bboxList[0] * width) / 1000) - DEFAULT_BBOX_SIZE / 2),
      Math.max(0, Math.round((bboxList[1] * height) / 1000) - DEFAULT_BBOX_SIZE / 2),
      Math.min(width, Math.round((bboxList[0] * width) / 1000) + DEFAULT_BBOX_SIZE / 2),
      Math.min(height, Math.round((bboxList[1] * height) / 1000) + DEFAULT_BBOX_SIZE / 2),
    ];
  }

  // Length 8: treat as a polygon, use [0,1] and [4,5] as the corners.
  if (bboxList.length === 8) {
    return [
      Math.round((bboxList[0] * width) / 1000),
      Math.round((bboxList[1] * height) / 1000),
      Math.round((bboxList[4] * width) / 1000),
      Math.round((bboxList[5] * height) / 1000),
    ];
  }

  throw new Error(`invalid bbox data for doubao-vision mode: ${JSON.stringify(bbox)}`);
}

/**
 * Adapt a bbox for the given VL mode.
 *
 * Behaviorally equivalent: legacy `adaptBbox()`.
 *
 * Dispatches to the per-mode adapter and applies `rightLimit`/`bottomLimit`
 * clamping at the end (preserving the legacy clamping behavior).
 *
 * @param bbox - The raw bbox from the VLM (varies by vlMode).
 * @param width - Image width in pixels.
 * @param height - Image height in pixels.
 * @param rightLimit - Right clamp (defaults to width).
 * @param bottomLimit - Bottom clamp (defaults to height).
 * @param vlMode - VL mode (controls which adapter to use).
 * @returns `[x1, y1, x2, y2]` in pixel coords.
 */
export function adaptBbox(
  bbox: readonly number[] | readonly string[] | string,
  width: number,
  height: number,
  rightLimit: number = width,
  bottomLimit: number = height,
  vlMode?: VLMode,
): [number, number, number, number] {
  let result: [number, number, number, number];
  if (vlMode === 'doubao-vision' || vlMode === 'vlm-ui-tars') {
    result = adaptDoubaoBbox(bbox, width, height);
  } else if (vlMode === 'gemini') {
    result = adaptGeminiBbox(bbox as readonly number[], width, height);
  } else if (vlMode === 'qwen3-vl') {
    result = normalized01000(bbox as readonly number[], width, height);
  } else {
    // qwen-vl or undefined (default) — pixel coords.
    result = adaptQwenBbox(bbox as readonly number[]);
  }

  // Apply rightLimit/bottomLimit clamping (legacy behavior).
  result[2] = Math.min(result[2], rightLimit);
  result[3] = Math.min(result[3], bottomLimit);

  return result;
}
