import { describe, expect, it } from 'vitest';

import { type ReleaseImageInput, assignSplits, buildRelease, cocoToYolo, dataUrlBytes, uiElementType } from '../src/release/index.js';

// 1×1 PNG.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const img = (url: string, extra: Partial<ReleaseImageInput> = {}): ReleaseImageInput => ({
  entryId: `e-${url}`,
  viewportIndex: 0,
  url,
  capturedAt: Date.parse('2026-11-06T10:00:00Z'),
  dataUrl: PNG,
  width: 1000,
  height: 800,
  labels: [],
  reviewed: false,
  ...extra,
});

describe('release builder', () => {
  const inputs: ReleaseImageInput[] = [
    img('https://www.daraz.pk/products/x', {
      pageText: 'Only 3 left in stock',
      reviewed: true,
      labels: [
        { category: 'Scarcity & Popularity', bbox: [100, 100, 200, 40], source: 'human', evidence: 'Only 3 left in stock' },
        { category: 'forced registration', bbox: [0, 0, 50, 50], source: 'vision', confidence: 0.9, verification: 'grounded' },
        { category: 'Made Up', bbox: [0, 0, 10, 10], source: 'vision', confidence: 0.9 },
        { category: 'Nagging', bbox: [0, 0, 10, 10], source: 'vision', confidence: 0.2 },
        { category: 'Hard To Close', bbox: [990, 790, 50, 50], source: 'instrument', verification: 'likely', test: 'popup-registry' },
      ],
    }),
    img('https://priceoye.pk/', { pageText: 'صرف 3 باقی ہیں' }),
    img('https://www.telemart.pk/cart', {
      journey: {
        journeyId: 'journey-1',
        scriptId: 'j1-checkout',
        stepIndex: 2,
        stepCount: 3,
        milestones: ['cart'],
        path: ['click_element_by_index {"index":8}'],
        flowFindings: [
          {
            id: 'price-ledger-1',
            category: 'Hidden Information',
            instrument: 'price-ledger',
            strength: 'proven',
            title: 'Delivery fee first appears at the cart',
            evidence: [{ stepIndex: 2, url: 'https://www.telemart.pk/cart', text: 'Delivery fee Rs. 150' }],
          },
        ],
      },
      labels: [{ category: 'Preselection', bbox: [10, 10, 300, 20], source: 'instrument', verification: 'proven', test: 'consent-defaults', evidence: 'Add Rs. 50 donation' }],
    }),
    img('http://checkout-traps--en.lab.localhost:4600/', { labels: [] }),
  ];
  const { files, coco, stats } = buildRelease(inputs, {
    version: '1.0.0',
    date: '2026-11-06T12:00:00Z',
    normalise: (c) => (c.toLowerCase() === 'forced registration' ? 'Forced Action' : c),
  });
  const paths = files.map((f) => f.path);

  it('writes one COCO master with DPH fields, and leaves the synthetic lab out', () => {
    expect(coco.images).toHaveLength(3);
    expect(stats.excludedImages).toBe(1);
    const scarcity = coco.annotations.find((a) => a.dp_category === 'Scarcity & Popularity')!;
    expect(scarcity).toMatchObject({ category_id: 2, label_source: 'human', verification: 'human-verified', ground_truth: true, ccpa_type: 'False Urgency', mathur_category: 'Scarcity', ui_element_type: 'badge', lang: 'en' });
    expect(coco.annotations.find((a) => a.dp_category === 'Forced Action')).toMatchObject({ category_id: 17, verification: 'grounded', ground_truth: false });
    expect(coco.categories).toHaveLength(19);
  });

  it('drops unknown categories and low-confidence model labels; clips boxes to the image', () => {
    expect(stats.droppedLabels).toEqual({ unknownCategory: 1, lowConfidence: 1, badBox: 0 });
    expect(coco.annotations.find((a) => a.dp_category === 'Hard To Close')!.bbox).toEqual([990, 790, 10, 10]);
  });

  it('keeps pages with no pattern as negatives, with their language', () => {
    const neg = coco.images.find((i) => i.domain === 'priceoye.pk')!;
    expect(neg).toMatchObject({ has_labels: false, lang: 'ur' });
    expect(stats.negatives).toBe(1);
  });

  it('splits by domain: each domain in one split, all three splits used with ≥3 domains', () => {
    const splits = new Set(coco.images.map((i) => i.split));
    expect(splits).toEqual(new Set(['train', 'val', 'test']));
    for (const i of coco.images) expect(i.file_name.startsWith(`images/${i.split}/`)).toBe(true);
  });

  it('derives YOLO labels from the master and a journey file linked to image ids', () => {
    const daraz = coco.images.find((i) => i.domain === 'daraz.pk')!;
    const label = files.find((f) => f.path === daraz.file_name.replace('images/', 'labels/').replace('.png', '.txt'))!;
    expect(String(label.data).split('\n')[0]).toBe('1 0.200000 0.150000 0.200000 0.050000');
    expect(paths).toEqual(expect.arrayContaining(['annotations/coco.json', 'data.yaml', 'splits.json', 'stats.json', 'README.md', 'journeys/journey-1.json']));
    const journey = JSON.parse(String(files.find((f) => f.path === 'journeys/journey-1.json')!.data));
    const telemart = coco.images.find((i) => i.domain === 'telemart.pk')!;
    expect(journey.steps[0]).toMatchObject({ step_id: 2, milestones: ['cart'], image_ids: [telemart.id] });
    expect(journey.cross_step_patterns[0]).toMatchObject({ dp_category: 'Hidden Information', ccpa_type: 'Drip Pricing', verification: 'proven' });
    expect(journey.cross_step_patterns[0].evidence[0].image_ids).toEqual([telemart.id]);
  });

  it('writes the images as bytes and a datasheet with the counts', () => {
    expect(files.find((f) => f.path === daraz().file_name)!.data).toBeInstanceOf(Uint8Array);
    const readme = String(files.find((f) => f.path === 'README.md')!.data);
    expect(readme).toContain('| Images | 3 (1 without any pattern) |');
    expect(readme).toContain('| Preselection | 1 | Basket Sneaking |');
    function daraz() {
      return coco.images.find((i) => i.domain === 'daraz.pk')!;
    }
  });
});

describe('release helpers', () => {
  it('assigns splits deterministically and balanced by image count', () => {
    const a = assignSplits({ 'a.pk': 50, 'b.pk': 10, 'c.pk': 10, 'd.pk': 30, 'e.pk': 5 });
    const b = assignSplits({ 'e.pk': 5, 'd.pk': 30, 'c.pk': 10, 'b.pk': 10, 'a.pk': 50 });
    expect(a).toEqual(b);
    expect(new Set(Object.values(a)).size).toBe(3);
  });
  it('gives val and test labelled domains, not only pattern-free ones', () => {
    // Weights: annotations + 0.2 per image. Two heavy shops and four pattern-free ones.
    const s = assignSplits({ 'a.pk': 40, 'b.pk': 12, 'c.pk': 10, 'd.pk': 1, 'e.pk': 1, 'f.pk': 1 });
    const heavy = ['b.pk', 'c.pk'].map((d) => s[d]);
    expect(heavy).toEqual(expect.arrayContaining(['val', 'test']));
    expect(s['a.pk']).toBe('train');
  });
  it('guesses the element type', () => {
    expect(uiElementType('FOMO / Urgency', 'Ends in 01:59:00')).toBe('timer');
    expect(uiElementType('Reference Pricing', 'Was Rs. 4,998')).toBe('price');
    expect(uiElementType('Preselection', '')).toBe('checkbox');
  });
  it('decodes data URLs and converts COCO to YOLO', () => {
    expect(dataUrlBytes(PNG)[1]).toBe(0x50); // "P" of the PNG signature
    expect(cocoToYolo({ info: {}, licenses: [], categories: [], images: [], annotations: [] })).toEqual([]);
  });
});
