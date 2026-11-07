import { describe, expect, it } from 'vitest';

import {
  type DedupeCandidate,
  differenceHash,
  findDuplicateGroups,
  hammingHex,
} from '../src/collection/dedupe.js';

const e = (
  id: string,
  url: string,
  timestamp: number,
  extra: Partial<DedupeCandidate> = {},
): DedupeCandidate => ({ id, url, timestamp, reviewed: false, ...extra });

describe('duplicate pages', () => {
  it('groups the same page (tracking variants) and keeps the reviewed one, else the newest', () => {
    const groups = findDuplicateGroups([
      e('a', 'https://www.daraz.pk/products/x.html?spm=1', 1),
      e('b', 'https://daraz.pk/products/x.html', 2, { reviewed: true }),
      e('c', 'https://daraz.pk/products/x.html#reviews', 3),
      e('d', 'https://daraz.pk/products/y.html', 4),
    ]);
    expect(groups).toEqual([
      { reason: 'same-page', keep: 'b', remove: ['a', 'c'] },
    ]);
  });

  it('groups near-identical screenshots on the same site, never across sites or journey pages', () => {
    const groups = findDuplicateGroups([
      e('p1', 'https://shop.pk/item?id=1', 1, {
        fingerprint: 'ffff0000ffff0000',
      }),
      e('p2', 'https://shop.pk/item-1', 2, { fingerprint: 'ffff0000ffff0001' }),
      e('p3', 'https://other.pk/item', 3, { fingerprint: 'ffff0000ffff0000' }),
      e('j', 'https://shop.pk/cart', 4, {
        fingerprint: 'ffff0000ffff0000',
        journey: true,
      }),
    ]);
    expect(groups).toEqual([
      { reason: 'same-screenshot', keep: 'p2', remove: ['p1'] },
    ]);
  });

  it('hashes 9×8 grey levels into 64 bits and measures distance', () => {
    const ramp = Array.from({ length: 72 }, (_, i) => 255 - (i % 9) * 20); // every pixel brighter than its right neighbour
    expect(differenceHash(ramp)).toBe('ffffffffffffffff');
    expect(hammingHex('ffffffffffffffff', 'fffffffffffffff0')).toBe(4);
  });
});
