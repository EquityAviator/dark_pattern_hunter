/**
 * @darkpatternhunter/domain — Coordinate spaces and conversion primitives.
 */

import type { BoundingBox } from './bounding-box.js';

export interface ViewportMetadata {
  readonly width: number;
  readonly height: number;
  readonly scrollY: number;
  readonly scrollHeight: number;
  readonly devicePixelRatio: number;
}

export function viewportToPageAbsolute(
  box: BoundingBox,
  viewport: Pick<ViewportMetadata, 'scrollY'>,
): BoundingBox {
  return Object.freeze({ ...box, y: box.y + viewport.scrollY });
}

export function pageAbsoluteToViewport(
  box: BoundingBox,
  viewport: Pick<ViewportMetadata, 'scrollY'>,
): BoundingBox {
  return Object.freeze({ ...box, y: box.y - viewport.scrollY });
}

export function cssToDevice(box: BoundingBox, devicePixelRatio: number): BoundingBox {
  return Object.freeze({
    x: box.x * devicePixelRatio,
    y: box.y * devicePixelRatio,
    width: box.width * devicePixelRatio,
    height: box.height * devicePixelRatio,
    source: box.source,
  });
}

export function deviceToCss(box: BoundingBox, devicePixelRatio: number): BoundingBox {
  return Object.freeze({
    x: box.x / devicePixelRatio,
    y: box.y / devicePixelRatio,
    width: box.width / devicePixelRatio,
    height: box.height / devicePixelRatio,
    source: box.source,
  });
}

export function bboxIntersectsViewport(
  box: BoundingBox,
  viewportTop: number,
  viewportHeight: number,
): boolean {
  const boxBottom = box.y + box.height;
  const viewportBottom = viewportTop + viewportHeight;
  return boxBottom > viewportTop && box.y < viewportBottom;
}

export function clampBboxToBounds(
  box: BoundingBox,
  imageWidth: number,
  imageHeight: number,
): BoundingBox {
  const x = Math.max(0, Math.min(box.x, imageWidth - 1));
  const y = Math.max(0, Math.min(box.y, imageHeight - 1));
  const width = Math.min(box.width, imageWidth - x);
  const height = Math.min(box.height, imageHeight - y);
  return Object.freeze({ x, y, width, height, source: box.source });
}
