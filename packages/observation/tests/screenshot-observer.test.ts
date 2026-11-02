import { describe, it, expect } from 'vitest';
import { quickImageHash, areScreenshotsIdentical, readPngSize } from '../src/screenshot/screenshot-observer.js';

/** Minimal PNG header (signature + IHDR) for the given size, base64-encoded. */
function pngHeader(width: number, height: number): string {
  const bytes = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52];
  for (const v of [width, height]) bytes.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  bytes.push(8, 6, 0, 0, 0);
  return btoa(String.fromCharCode(...bytes));
}

describe('screenshot-observer', () => {
  describe('readPngSize', () => {
    it('reads width and height from the IHDR chunk', () => {
      expect(readPngSize(pngHeader(1920, 1080))).toEqual({ width: 1920, height: 1080 });
    });

    it('accepts a data URL', () => {
      expect(readPngSize(`data:image/png;base64,${pngHeader(2560, 1440)}`)).toEqual({
        width: 2560,
        height: 1440,
      });
    });

    it('reads a real 1x1 PNG', () => {
      const onePixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      expect(readPngSize(onePixel)).toEqual({ width: 1, height: 1 });
    });

    it('returns null for non-PNG data', () => {
      expect(readPngSize('/9j/4AAQSkZJRgABAQAAAQABAAD')).toBeNull();
      expect(readPngSize('not base64 !!!')).toBeNull();
    });
  });

  describe('quickImageHash', () => {
    it('returns a hex string', () => {
      const hash = quickImageHash('abc123');
      expect(hash).toMatch(/^[0-9a-f]+$/);
    });

    it('returns identical hashes for identical inputs', () => {
      const data = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      expect(quickImageHash(data)).toBe(quickImageHash(data));
    });

    it('returns different hashes for different inputs', () => {
      const a = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const b = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJgggX==';
      expect(quickImageHash(a)).not.toBe(quickImageHash(b));
    });
  });

  describe('areScreenshotsIdentical', () => {
    it('returns true for identical hashes', () => {
      const hash = 'abcdef0123456789';
      expect(areScreenshotsIdentical(hash, hash)).toBe(true);
    });

    it('returns false for very different hashes', () => {
      expect(areScreenshotsIdentical('0000000000000000', 'ffffffffffffffff')).toBe(false);
    });

    it('returns false for different-length hashes', () => {
      expect(areScreenshotsIdentical('abc', 'abcd')).toBe(false);
    });
  });
});
