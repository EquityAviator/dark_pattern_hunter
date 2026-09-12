/**
 * @darkpatternhunter/domain — Bounding box types and coordinate primitives.
 */

export interface BoundingBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly source?: 'vlm' | 'dom' | 'manual' | 'merged';
}

export interface NormalizedBoundingBox {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface TwoCornerBox {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export function bboxFromTwoCornerPixels(box: TwoCornerBox): BoundingBox {
  const x1 = Math.min(box.x1, box.x2);
  const x2 = Math.max(box.x1, box.x2);
  const y1 = Math.min(box.y1, box.y2);
  const y2 = Math.max(box.y1, box.y2);
  return Object.freeze({
    x: x1, y: y1,
    width: Math.max(0, x2 - x1),
    height: Math.max(0, y2 - y1),
    source: 'vlm',
  });
}

export function bboxFromNormalized(
  box: NormalizedBoundingBox,
  imageWidth: number,
  imageHeight: number,
): BoundingBox {
  const x1 = Math.min(box.x1, box.x2) * (imageWidth / 1000);
  const x2 = Math.max(box.x1, box.x2) * (imageWidth / 1000);
  const y1 = Math.min(box.y1, box.y2) * (imageHeight / 1000);
  const y2 = Math.max(box.y1, box.y2) * (imageHeight / 1000);
  return Object.freeze({
    x: x1, y: y1,
    width: Math.max(0, x2 - x1),
    height: Math.max(0, y2 - y1),
    source: 'vlm',
  });
}

export function bboxFromGemini(
  box: { ymin: number; xmin: number; ymax: number; xmax: number },
  imageWidth: number,
  imageHeight: number,
): BoundingBox {
  return bboxFromNormalized(
    { x1: box.xmin, y1: box.ymin, x2: box.xmax, y2: box.ymax },
    imageWidth, imageHeight,
  );
}

export function bboxFromXYWH(x: number, y: number, width: number, height: number): BoundingBox {
  return Object.freeze({
    x: Math.max(0, x), y: Math.max(0, y),
    width: Math.max(0, width),
    height: Math.max(0, height),
    source: 'vlm',
  });
}

export function bboxToNormalized(
  box: BoundingBox,
  imageWidth: number,
  imageHeight: number,
): NormalizedBoundingBox {
  return Object.freeze({
    x1: (box.x / imageWidth) * 1000,
    y1: (box.y / imageHeight) * 1000,
    x2: ((box.x + box.width) / imageWidth) * 1000,
    y2: ((box.y + box.height) / imageHeight) * 1000,
  });
}

export function bboxCenter(box: BoundingBox): { readonly x: number; readonly y: number } {
  return Object.freeze({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
}

export function bboxArea(box: BoundingBox): number {
  return box.width * box.height;
}

export function bboxIoU(a: BoundingBox, b: BoundingBox): number {
  const intersectionX = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const intersectionY = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  const intersectionArea = intersectionX * intersectionY;
  const unionArea = bboxArea(a) + bboxArea(b) - intersectionArea;
  if (unionArea <= 0) return 0;
  return intersectionArea / unionArea;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export function bboxToYolo(
  box: BoundingBox,
  imageWidth: number,
  imageHeight: number,
): { readonly cx: number; readonly cy: number; readonly w: number; readonly h: number } {
  return Object.freeze({
    cx: (box.x + box.width / 2) / imageWidth,
    cy: (box.y + box.height / 2) / imageHeight,
    w: box.width / imageWidth,
    h: box.height / imageHeight,
  });
}

export function bboxToCoco(box: BoundingBox): readonly [number, number, number, number] {
  return Object.freeze([box.x, box.y, box.width, box.height]) as readonly [number, number, number, number];
}
