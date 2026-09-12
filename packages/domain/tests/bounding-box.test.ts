import { describe, it, expect } from 'vitest';
import {
  bboxFromTwoCornerPixels,
  bboxFromNormalized,
  bboxFromGemini,
  bboxFromXYWH,
  bboxToNormalized,
  bboxCenter,
  bboxArea,
  bboxIoU,
  bboxToYolo,
  bboxToCoco,
} from '../src/coordinates/bounding-box.js';
import {
  viewportToPageAbsolute,
  pageAbsoluteToViewport,
  cssToDevice,
  deviceToCss,
  bboxIntersectsViewport,
  clampBboxToBounds,
} from '../src/coordinates/conversion.js';

describe('bounding-box', () => {
  describe('bboxFromTwoCornerPixels', () => {
    it('constructs from [x1,y1,x2,y2] absolute pixels', () => {
      const box = bboxFromTwoCornerPixels({ x1: 100, y1: 200, x2: 300, y2: 400 });
      expect(box.x).toBe(100);
      expect(box.y).toBe(200);
      expect(box.width).toBe(200);
      expect(box.height).toBe(200);
      expect(box.source).toBe('vlm');
    });

    it('handles inverted corners (x2 < x1)', () => {
      const box = bboxFromTwoCornerPixels({ x1: 300, y1: 400, x2: 100, y2: 200 });
      expect(box.x).toBe(100);
      expect(box.y).toBe(200);
      expect(box.width).toBe(200);
      expect(box.height).toBe(200);
    });

    it('zero-area box returns zero width/height', () => {
      const box = bboxFromTwoCornerPixels({ x1: 100, y1: 200, x2: 100, y2: 200 });
      expect(box.width).toBe(0);
      expect(box.height).toBe(0);
    });
  });

  describe('bboxFromNormalized', () => {
    it('scales 0-1000 normalized to image dimensions', () => {
      const box = bboxFromNormalized({ x1: 0, y1: 0, x2: 500, y2: 500 }, 1280, 720);
      expect(box.x).toBe(0);
      expect(box.y).toBe(0);
      expect(box.width).toBeCloseTo(640, 1);
      expect(box.height).toBeCloseTo(360, 1);
    });

    it('1000 maps to full image size', () => {
      const box = bboxFromNormalized({ x1: 0, y1: 0, x2: 1000, y2: 1000 }, 1280, 720);
      expect(box.width).toBeCloseTo(1280, 1);
      expect(box.height).toBeCloseTo(720, 1);
    });
  });

  describe('bboxFromGemini', () => {
    it('swaps y/x order from Gemini format', () => {
      // Gemini: [ymin, xmin, ymax, xmax]
      const box = bboxFromGemini({ ymin: 0, xmin: 0, ymax: 500, xmax: 500 }, 1280, 720);
      expect(box.x).toBe(0);
      expect(box.y).toBe(0);
      expect(box.width).toBeCloseTo(640, 1);
      expect(box.height).toBeCloseTo(360, 1);
    });
  });

  describe('bboxFromXYWH', () => {
    it('constructs from x, y, width, height', () => {
      const box = bboxFromXYWH(100, 200, 300, 400);
      expect(box.x).toBe(100);
      expect(box.y).toBe(200);
      expect(box.width).toBe(300);
      expect(box.height).toBe(400);
    });

    it('clamps negative x/y to 0', () => {
      const box = bboxFromXYWH(-10, -20, 100, 100);
      expect(box.x).toBe(0);
      expect(box.y).toBe(0);
    });
  });

  describe('bboxToNormalized', () => {
    it('round-trips with bboxFromNormalized', () => {
      const original = { x1: 100, y1: 200, x2: 500, y2: 800 };
      const box = bboxFromNormalized(original, 1000, 1000);
      const back = bboxToNormalized(box, 1000, 1000);
      expect(back.x1).toBeCloseTo(original.x1, 0);
      expect(back.y1).toBeCloseTo(original.y1, 0);
      expect(back.x2).toBeCloseTo(original.x2, 0);
      expect(back.y2).toBeCloseTo(original.y2, 0);
    });
  });

  describe('bboxCenter', () => {
    it('returns center point', () => {
      const box = bboxFromXYWH(100, 100, 200, 100);
      const center = bboxCenter(box);
      expect(center.x).toBe(200);
      expect(center.y).toBe(150);
    });
  });

  describe('bboxArea', () => {
    it('computes width * height', () => {
      expect(bboxArea(bboxFromXYWH(0, 0, 100, 50))).toBe(5000);
    });
  });

  describe('bboxIoU', () => {
    it('returns 1 for identical boxes', () => {
      const a = bboxFromXYWH(0, 0, 100, 100);
      const b = bboxFromXYWH(0, 0, 100, 100);
      expect(bboxIoU(a, b)).toBeCloseTo(1, 5);
    });

    it('returns 0 for non-overlapping boxes', () => {
      const a = bboxFromXYWH(0, 0, 100, 100);
      const b = bboxFromXYWH(200, 200, 100, 100);
      expect(bboxIoU(a, b)).toBe(0);
    });

    it('returns 0.5 for half-overlap', () => {
      // Two 100x100 boxes side by side overlapping 50x100 = intersection 5000, union 15000
      const a = bboxFromXYWH(0, 0, 100, 100);
      const b = bboxFromXYWH(50, 0, 100, 100);
      // intersection: 50*100 = 5000
      // union: 10000 + 10000 - 5000 = 15000
      // IoU: 5000/15000 = 0.333
      expect(bboxIoU(a, b)).toBeCloseTo(1 / 3, 3);
    });
  });

  describe('bboxToYolo', () => {
    it('returns normalized [0,1] values', () => {
      const box = bboxFromXYWH(100, 100, 200, 100);
      const yolo = bboxToYolo(box, 1000, 1000);
      expect(yolo.cx).toBeCloseTo(0.2, 2); // (100 + 100) / 1000
      expect(yolo.cy).toBeCloseTo(0.15, 2); // (100 + 50) / 1000
      expect(yolo.w).toBeCloseTo(0.2, 2); // 200 / 1000
      expect(yolo.h).toBeCloseTo(0.1, 2); // 100 / 1000
    });
  });

  describe('bboxToCoco', () => {
    it('returns [x, y, w, h] tuple', () => {
      const box = bboxFromXYWH(100, 200, 300, 400);
      expect(bboxToCoco(box)).toEqual([100, 200, 300, 400]);
    });
  });
});

describe('conversion', () => {
  it('viewportToPageAbsolute adds scrollY to y', () => {
    const box = bboxFromXYWH(100, 200, 50, 50);
    const page = viewportToPageAbsolute(box, { scrollY: 500 });
    expect(page.y).toBe(700);
    expect(page.x).toBe(100); // unchanged
  });

  it('pageAbsoluteToViewport subtracts scrollY from y', () => {
    const box = bboxFromXYWH(100, 700, 50, 50);
    const viewport = pageAbsoluteToViewport(box, { scrollY: 500 });
    expect(viewport.y).toBe(200);
  });

  it('viewportToPageAbsolute and pageAbsoluteToViewport are inverses', () => {
    const original = bboxFromXYWH(50, 100, 200, 50);
    const roundTrip = pageAbsoluteToViewport(
      viewportToPageAbsolute(original, { scrollY: 1234 }),
      { scrollY: 1234 },
    );
    expect(roundTrip.x).toBe(original.x);
    expect(roundTrip.y).toBe(original.y);
    expect(roundTrip.width).toBe(original.width);
    expect(roundTrip.height).toBe(original.height);
  });

  it('cssToDevice multiplies by DPR', () => {
    const box = bboxFromXYWH(100, 200, 50, 75);
    const device = cssToDevice(box, 2);
    expect(device.x).toBe(200);
    expect(device.y).toBe(400);
    expect(device.width).toBe(100);
    expect(device.height).toBe(150);
  });

  it('deviceToCss divides by DPR', () => {
    const box = bboxFromXYWH(200, 400, 100, 150);
    const css = deviceToCss(box, 2);
    expect(css.x).toBe(100);
    expect(css.y).toBe(200);
    expect(css.width).toBe(50);
    expect(css.height).toBe(75);
  });

  it('cssToDevice and deviceToCss are inverses', () => {
    const original = bboxFromXYWH(123, 456, 78, 90);
    const roundTrip = deviceToCss(cssToDevice(original, 1.5), 1.5);
    expect(roundTrip.x).toBeCloseTo(original.x, 5);
    expect(roundTrip.y).toBeCloseTo(original.y, 5);
    expect(roundTrip.width).toBeCloseTo(original.width, 5);
    expect(roundTrip.height).toBeCloseTo(original.height, 5);
  });

  describe('bboxIntersectsViewport', () => {
    it('returns true when box is fully inside viewport', () => {
      const box = bboxFromXYWH(100, 100, 50, 50);
      expect(bboxIntersectsViewport(box, 0, 720)).toBe(true);
    });

    it('returns true when box partially overlaps viewport', () => {
      const box = bboxFromXYWH(0, 700, 100, 100); // bottom at 800
      expect(bboxIntersectsViewport(box, 0, 720)).toBe(true);
    });

    it('returns false when box is entirely below viewport', () => {
      const box = bboxFromXYWH(0, 1000, 100, 100);
      expect(bboxIntersectsViewport(box, 0, 720)).toBe(false);
    });

    it('returns false when box is entirely above viewport', () => {
      const box = bboxFromXYWH(0, 0, 100, 50);
      expect(bboxIntersectsViewport(box, 100, 720)).toBe(false);
    });
  });

  describe('clampBboxToBounds', () => {
    it('does not modify a box already inside bounds', () => {
      const box = bboxFromXYWH(100, 100, 200, 200);
      const clamped = clampBboxToBounds(box, 1280, 720);
      expect(clamped.x).toBe(100);
      expect(clamped.y).toBe(100);
      expect(clamped.width).toBe(200);
      expect(clamped.height).toBe(200);
    });

    it('clamps negative x/y to 0', () => {
      const box = bboxFromXYWH(-50, -100, 200, 200);
      const clamped = clampBboxToBounds(box, 1280, 720);
      expect(clamped.x).toBe(0);
      expect(clamped.y).toBe(0);
    });

    it('clamps box that extends beyond image bounds', () => {
      const box = bboxFromXYWH(1200, 700, 200, 200);
      const clamped = clampBboxToBounds(box, 1280, 720);
      expect(clamped.x).toBe(1200);
      expect(clamped.width).toBe(80); // 1280 - 1200
      expect(clamped.height).toBe(20); // 720 - 700
    });
  });
});
