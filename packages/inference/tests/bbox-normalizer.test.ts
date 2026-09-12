import { describe, it, expect } from 'vitest';
import {
  adaptBbox,
  adaptQwenBbox,
  adaptDoubaoBbox,
  adaptGeminiBbox,
  normalized01000,
  DEFAULT_BBOX_SIZE,
} from '../src/parsing/bbox-normalizer.js';

describe('bbox-normalizer — equivalence vs legacy adaptBbox', () => {
  describe('adaptQwenBbox', () => {
    it('returns [x1,y1,x2,y2] when 4 elements provided', () => {
      expect(adaptQwenBbox([100, 200, 300, 400])).toEqual([100, 200, 300, 400]);
    });

    it('rounds non-integer values', () => {
      expect(adaptQwenBbox([100.4, 200.6, 300.4, 400.6])).toEqual([100, 201, 300, 401]);
    });

    it('pads short bbox with default-size offsets', () => {
      // Length 2: [x1, y1] → [x1, y1, x1+defaultBboxSize, y1+defaultBboxSize]
      const result = adaptQwenBbox([100, 200]);
      expect(result).toEqual([100, 200, 100 + DEFAULT_BBOX_SIZE, 200 + DEFAULT_BBOX_SIZE]);
    });

    it('throws on bbox length < 2', () => {
      expect(() => adaptQwenBbox([100])).toThrow();
      expect(() => adaptQwenBbox([])).toThrow();
    });
  });

  describe('normalized01000', () => {
    it('scales 0-1000 coords to pixel space', () => {
      // 1000 / 1000 = 1 → imageWidth
      expect(normalized01000([0, 0, 1000, 1000], 1920, 1080)).toEqual([0, 0, 1920, 1080]);
      expect(normalized01000([500, 500, 1000, 1000], 1000, 1000)).toEqual([500, 500, 1000, 1000]);
    });

    it('rounds to integers', () => {
      // 500/1000 * 1920 = 960 (exact)
      expect(normalized01000([500, 250, 750, 500], 1920, 1080)).toEqual([960, 270, 1440, 540]);
    });
  });

  describe('adaptGeminiBbox', () => {
    it('swaps y-first order to x-first', () => {
      // Input is [y1, x1, y2, x2] normalized 0-1000
      // For width=1000, height=1000: [y1=100, x1=200, y2=300, x2=400]
      // → [left=200, top=100, right=400, bottom=300]
      expect(adaptGeminiBbox([100, 200, 300, 400], 1000, 1000)).toEqual([200, 100, 400, 300]);
    });

    it('scales normalized coords to pixel space', () => {
      // For width=2000, height=1000: [y1=100, x1=200, y2=300, x2=400]
      // → left=200/1000*2000=400, top=100/1000*1000=100, right=400/1000*2000=800, bottom=300/1000*1000=300
      expect(adaptGeminiBbox([100, 200, 300, 400], 2000, 1000)).toEqual([400, 100, 800, 300]);
    });
  });

  describe('adaptDoubaoBbox', () => {
    it('parses string format "940 445 969 490"', () => {
      expect(adaptDoubaoBbox('940 445 969 490', 1000, 1000)).toEqual([940, 445, 969, 490]);
    });

    it('parses 4-element number array', () => {
      expect(adaptDoubaoBbox([100, 200, 300, 400], 1000, 1000)).toEqual([100, 200, 300, 400]);
    });

    it('scales 4-element array to pixel space', () => {
      expect(adaptDoubaoBbox([100, 200, 300, 400], 2000, 1000)).toEqual([200, 200, 600, 400]);
    });

    it('handles 5-element array (extra confidence field)', () => {
      expect(adaptDoubaoBbox([100, 200, 300, 400, 95], 1000, 1000)).toEqual([100, 200, 300, 400]);
    });

    it('handles 2-element center point (expand to default size)', () => {
      // [500, 500] in 1000x1000 → expand by DEFAULT_BBOX_SIZE/2 on each side
      const result = adaptDoubaoBbox([500, 500], 1000, 1000);
      const half = DEFAULT_BBOX_SIZE / 2;
      expect(result).toEqual([500 - half, 500 - half, 500 + half, 500 + half]);
    });

    it('handles 8-element polygon (uses [0,1] and [4,5] as corners)', () => {
      // 8-element polygon: x1, y1, x2, y2, x3, y3, x4, y4
      // Use [0,1] and [4,5]
      const poly = [100, 200, 150, 200, 150, 250, 100, 250];
      expect(adaptDoubaoBbox(poly, 1000, 1000)).toEqual([100, 200, 150, 250]);
    });

    it('throws on invalid string format', () => {
      expect(() => adaptDoubaoBbox('invalid string', 1000, 1000)).toThrow();
    });

    it('throws on width/height <= 0', () => {
      expect(() => adaptDoubaoBbox([100, 200, 300, 400], 0, 0)).toThrow();
    });
  });

  describe('adaptBbox (dispatcher)', () => {
    it('routes to adaptDoubaoBbox for doubao-vision mode', () => {
      const result = adaptBbox([100, 200, 300, 400], 1000, 1000, 1000, 1000, 'doubao-vision');
      expect(result).toEqual([100, 200, 300, 400]);
    });

    it('routes to adaptDoubaoBbox for vlm-ui-tars mode', () => {
      const result = adaptBbox([100, 200, 300, 400], 1000, 1000, 1000, 1000, 'vlm-ui-tars');
      expect(result).toEqual([100, 200, 300, 400]);
    });

    it('routes to adaptGeminiBbox for gemini mode', () => {
      const result = adaptBbox([100, 200, 300, 400], 1000, 1000, 1000, 1000, 'gemini');
      // Gemini swaps: [y1, x1, y2, x2] → [x1, y1, x2, y2]
      expect(result).toEqual([200, 100, 400, 300]);
    });

    it('routes to normalized01000 for qwen3-vl mode', () => {
      const result = adaptBbox([100, 200, 300, 400], 1000, 1000, 1000, 1000, 'qwen3-vl');
      expect(result).toEqual([100, 200, 300, 400]);
    });

    it('routes to adaptQwenBbox for qwen-vl mode (default pixel coords)', () => {
      const result = adaptBbox([100, 200, 300, 400], 1000, 1000, 1000, 1000, 'qwen-vl');
      expect(result).toEqual([100, 200, 300, 400]);
    });

    it('routes to adaptQwenBbox for undefined vlMode', () => {
      const result = adaptBbox([100, 200, 300, 400], 1000, 1000, 1000, 1000, undefined);
      expect(result).toEqual([100, 200, 300, 400]);
    });

    it('applies rightLimit/bottomLimit clamping', () => {
      // bbox with x2=1900, but rightLimit=1500 → x2 clamped to 1500
      const result = adaptBbox([100, 200, 1900, 1000], 1920, 1080, 1500, 800, undefined);
      expect(result[2]).toBe(1500);
      expect(result[3]).toBe(800);
    });

    it('default rightLimit/bottomLimit = width/height', () => {
      const result = adaptBbox([100, 200, 1900, 1000], 1920, 1080, undefined, undefined, undefined);
      expect(result).toEqual([100, 200, 1900, 1000]);
    });
  });
});
