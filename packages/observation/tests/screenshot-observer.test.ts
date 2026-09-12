import { describe, it, expect } from 'vitest';
import { quickImageHash, areScreenshotsIdentical } from '../src/screenshot/screenshot-observer.js';

describe('screenshot-observer', () => {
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
