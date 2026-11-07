import { describe, expect, it } from 'vitest';

import {
  type QueueItem,
  afterFailure,
  afterSuccess,
  canonicalPageKey,
  pickNext,
  planEnqueue,
  queueCounts,
  recoverInterrupted,
} from '../src/collection/queue.js';

const T0 = 1_000_000;

describe('canonical page key', () => {
  it('drops tracking parameters, hash, www and trailing slash; sorts the rest', () => {
    expect(
      canonicalPageKey(
        'https://www.daraz.pk/products/x-i1.html?spm=a2a0e&b=2&a=1#reviews',
      ),
    ).toBe('daraz.pk/products/x-i1.html?a=1&b=2');
    expect(canonicalPageKey('https://priceoye.pk/mobiles/?utm_source=fb')).toBe(
      'priceoye.pk/mobiles',
    );
    expect(canonicalPageKey('https://Shop.pk/')).toBe('shop.pk/');
  });
});

describe('collection queue', () => {
  const { add } = planEnqueue(
    [],
    [
      'https://daraz.pk/a',
      'https://daraz.pk/b',
      'https://priceoye.pk/c',
      'https://daraz.pk/a?spm=x',
    ],
    'analyze',
    { now: T0 },
  );

  it('enqueues each page once (tracking variants are the same page)', () => {
    expect(add.map((i) => i.key)).toEqual([
      'daraz.pk/a',
      'daraz.pk/b',
      'priceoye.pk/c',
    ]);
    const again = planEnqueue(
      add,
      ['https://www.daraz.pk/a/', 'https://daraz.pk/d'],
      'analyze',
      { now: T0 },
    );
    expect(again.duplicates).toBe(1);
    expect(again.add.map((i) => i.key)).toEqual(['daraz.pk/d']);
    // The same page in another mode (a journey) is a different job.
    expect(
      planEnqueue(add, ['https://daraz.pk/a'], 'journey', {
        scriptId: 'j1-checkout',
        now: T0,
      }).add,
    ).toHaveLength(1);
  });

  it('picks the oldest item whose site is not on cool-down', () => {
    expect(pickNext(add, {}, T0).item?.key).toBe('daraz.pk/a');
    // daraz.pk was just visited: the next ready one is on another site.
    expect(
      pickNext(add.slice(1), { 'daraz.pk': T0 - 5_000 }, T0).item?.key,
    ).toBe('priceoye.pk/c');
    // Only daraz.pk left and still cooling down: wait the remaining 15 s.
    expect(pickNext([add[1]], { 'daraz.pk': T0 - 5_000 }, T0)).toEqual({
      waitMs: 15_000,
    });
    expect(pickNext([], {}, T0)).toEqual({});
  });

  it('retries a failure once after a back-off, then marks it failed', () => {
    const first = afterFailure(add[0], 'timeout', T0);
    expect(first).toMatchObject({
      state: 'waiting',
      attempts: 1,
      notBefore: T0 + 60_000,
    });
    expect(pickNext([first], {}, T0 + 1_000)).toEqual({ waitMs: 59_000 });
    expect(afterFailure(first, 'timeout again', T0 + 70_000)).toMatchObject({
      state: 'failed',
      attempts: 2,
      error: 'timeout again',
    });
  });

  it('recovers items left running by a closed panel, and counts states', () => {
    const items: QueueItem[] = [
      { ...add[0], state: 'running' },
      afterSuccess(add[1], ['e1'], T0),
      add[2],
    ];
    expect(recoverInterrupted(items, T0).map((i) => [i.key, i.state])).toEqual([
      ['daraz.pk/a', 'waiting'],
    ]);
    expect(queueCounts(items)).toMatchObject({
      running: 1,
      done: 1,
      waiting: 1,
    });
  });
});
