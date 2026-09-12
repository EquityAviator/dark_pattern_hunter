import { describe, it, expect } from 'vitest';
import { validateBoundingBox, bboxIntersectsViewport } from '../src/validation/bounding-box-validator.js';
import type { BoundingBox } from '@darkpatternhunter/domain';

function makeBox(x: number, y: number, w: number, h: number): BoundingBox {
  return { x, y, width: w, height: h, source: 'vlm' };
}

describe('bounding-box-validator', () => {
  describe('validateBoundingBox', () => {
    it('returns valid box unchanged (clamped)', () => {
      const box = makeBox(100, 100, 200, 200);
      const result = validateBoundingBox(box, 1280, 720);
      expect(result).not.toBeNull();
      expect(result?.x).toBe(100);
      expect(result?.width).toBe(200);
    });

    it('rejects zero-width box', () => {
      const box = makeBox(100, 100, 0, 200);
      expect(validateBoundingBox(box, 1280, 720)).toBeNull();
    });

    it('rejects zero-height box', () => {
      const box = makeBox(100, 100, 200, 0);
      expect(validateBoundingBox(box, 1280, 720)).toBeNull();
    });

    it('rejects negative-width box', () => {
      const box = makeBox(100, 100, -50, 200);
      expect(validateBoundingBox(box, 1280, 720)).toBeNull();
    });

    it('rejects box smaller than MIN_BBOX_DIMENSION (10px)', () => {
      const box = makeBox(100, 100, 5, 5);
      expect(validateBoundingBox(box, 1280, 720)).toBeNull();
    });

    it('rejects box that covers > 80% of viewport in both dimensions', () => {
      const box = makeBox(0, 0, 1100, 650); // > 80% of 1280×720.
      expect(validateBoundingBox(box, 1280, 720)).toBeNull();
    });

    it('clamps box that extends beyond image bounds', () => {
      const box = makeBox(1200, 700, 200, 200);
      const result = validateBoundingBox(box, 1280, 720);
      expect(result).not.toBeNull();
      expect(result?.x).toBe(1200);
      expect(result?.width).toBe(80); // 1280 - 1200
      expect(result?.height).toBe(20); // 720 - 700
    });
  });

  describe('bboxIntersectsViewport', () => {
    it('returns true when box is fully inside viewport', () => {
      const box = makeBox(100, 100, 50, 50);
      expect(bboxIntersectsViewport(box, 0, 720)).toBe(true);
    });

    it('returns true when box partially overlaps viewport', () => {
      const box = makeBox(0, 700, 100, 100);
      expect(bboxIntersectsViewport(box, 0, 720)).toBe(true);
    });

    it('returns false when box is entirely below viewport', () => {
      const box = makeBox(0, 1000, 100, 100);
      expect(bboxIntersectsViewport(box, 0, 720)).toBe(false);
    });

    it('returns false when box is entirely above viewport', () => {
      const box = makeBox(0, 0, 100, 50);
      expect(bboxIntersectsViewport(box, 100, 720)).toBe(false);
    });
  });
});
