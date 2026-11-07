import { describe, expect, it } from 'vitest';

import {
  reviewOrder,
  reviewProgress,
  reviewRank,
} from '../src/collection/review.js';

describe('keyboard review order', () => {
  it('puts proven and instrument labels first, then located, then claims', () => {
    expect(reviewRank({ verification: 'instrument' })).toBe(0);
    expect(reviewRank({ verification: 'grounded' })).toBe(1);
    expect(reviewRank({ bboxSource: 'dom' })).toBe(1);
    expect(reviewRank({ verification: 'claim' })).toBe(2);
    expect(reviewRank({})).toBe(3);
    expect(
      reviewOrder([
        { verification: 'claim', confidence: 0.9 },
        { verification: 'proven', confidence: 0.5 },
        { verification: 'grounded', confidence: 0.6 },
        { verification: 'grounded', confidence: 0.8 },
        {},
      ]),
    ).toEqual([1, 3, 2, 0, 4]);
  });

  it('counts decisions', () => {
    expect(reviewProgress(['accepted', 'rejected', null, 'accepted'])).toEqual({
      accepted: 2,
      rejected: 1,
      open: 1,
    });
  });
});
