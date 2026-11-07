import { describe, expect, it } from 'vitest';

import {
  coverage,
  pageLanguage,
  pageTypeOf,
} from '../src/collection/coverage.js';

describe('page type', () => {
  it('uses the furthest journey milestone, else the URL', () => {
    expect(
      pageTypeOf('https://daraz.pk/', ['home', 'product', 'cart', 'shipping']),
    ).toBe('checkout');
    expect(
      pageTypeOf('https://www.daraz.pk/products/earbuds-i123-s456.html'),
    ).toBe('product');
    expect(pageTypeOf('https://priceoye.pk/search?q=phone')).toBe('listing');
    expect(pageTypeOf('https://shop.pk/cart')).toBe('cart');
    expect(pageTypeOf('https://shop.pk/')).toBe('home');
    expect(pageTypeOf('https://shop.pk/account/subscription/cancel')).toBe(
      'cancellation',
    );
    expect(pageTypeOf('not a url')).toBe('other');
  });
});

describe('coverage', () => {
  const c = coverage(
    [
      {
        id: 'a',
        url: 'https://daraz.pk/',
        reviewed: true,
        labelCategories: ['Nagging', 'Nagging', 'FOMO / Urgency'],
        text: 'Flash sale ends today',
      },
      {
        id: 'b',
        url: 'https://www.daraz.pk/products/x-i1.html',
        reviewed: false,
        labelCategories: ['Scarcity & Popularity'],
        text: 'جلدی کریں صرف 2 باقی',
      },
      {
        id: 'c',
        url: 'https://priceoye.pk/cart',
        reviewed: false,
        labelCategories: [],
        milestones: ['cart'],
      },
    ],
    {
      target: 2,
      scripts: [
        {
          id: 'j1-checkout',
          title: 'J1',
          targets: ['Sneaking', 'Preselection'],
        },
        { id: 'j6-nagging', title: 'J6', targets: ['Nagging'] },
      ],
    },
  );

  it('counts sites, page types, languages and the reviewed share', () => {
    expect(c.entries).toBe(3);
    expect(c.reviewed).toBe(1);
    expect(c.sites[0]).toMatchObject({
      domain: 'daraz.pk',
      pages: 2,
      reviewed: 1,
      labels: 4,
    });
    expect(c.pageTypes).toMatchObject({ home: 1, product: 1, cart: 1 });
    expect(c.languages).toMatchObject({ en: 1, ur: 1, unknown: 1 });
  });

  it('counts labels per category and suggests the emptiest ones with their scripts', () => {
    expect(c.categories.find((x) => x.category === 'Nagging')).toMatchObject({
      labels: 2,
      reviewedLabels: 2,
      pages: 1,
      examples: ['a'],
    });
    expect(c.suggestions.some((s) => s.category === 'Nagging')).toBe(false); // target met
    const sneaking = c.suggestions.find((s) => s.category === 'Sneaking')!;
    expect(sneaking).toMatchObject({
      missing: 2,
      pageTypes: ['cart', 'checkout'],
      scripts: [{ id: 'j1-checkout', title: 'J1' }],
    });
    // Emptiest first: every zero-label category comes before FOMO (1 label).
    expect(c.suggestions.at(-1)?.category).toMatch(/FOMO|Scarcity/);
  });
});

describe('page language', () => {
  it('ignores scripts, styles and tags', () => {
    expect(
      pageLanguage(
        '<script>var english = "words only here"</script><p>جلدی کریں صرف 2 باقی</p>',
      ),
    ).toBe('ur');
    expect(pageLanguage('<style>.a{}</style>')).toBe('unknown');
  });
});
