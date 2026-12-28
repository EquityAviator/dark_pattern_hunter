import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller';
import { describe, expect, it } from 'vitest';
import { snapshotToCandidates } from './evidenceCandidates';
import { candidatesToMarks, witnessFactsFrom } from './setOfMarks';

const snap = {
  url: 'https://shop.example/p/1',
  title: 'p',
  capturedAt: '',
  viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 1000, scrollHeight: 4000, devicePixelRatio: 1 },
  elements: [
    { index: 3, tagName: 'button', text: 'Add to cart', attributes: {}, rect: { x: 900, y: 300, width: 200, height: 40 }, pageRect: { x: 900, y: 1300, width: 200, height: 40 } },
    { index: 4, tagName: 'a', text: 'Help', attributes: {}, rect: { x: 10, y: -50, width: 40, height: 20 }, pageRect: { x: 10, y: 950, width: 40, height: 20 } },
  ],
  formControls: [
    { tagName: 'input', type: 'checkbox', name: 'ins', label: 'Add insurance Rs 199', checked: true, value: 'on', disabled: false, visible: true, pageRect: { x: 100, y: 1500, width: 16, height: 16 } },
  ],
  overlays: [
    { kind: 'fixed-layer', text: 'Site header', rect: { x: 0, y: 0, width: 1280, height: 80 }, viewportCoverage: 0.08, closeControls: [] },
    { kind: 'dialog', text: 'Wait! 10% off', rect: { x: 340, y: 200, width: 600, height: 400 }, viewportCoverage: 0.23, closeControls: [{ text: '', width: 12, height: 12 }] },
  ],
  textBlocks: [
    { text: 'Rs. 4,999', pageRect: { x: 500, y: 1200, width: 80, height: 20 }, strike: true },
    { text: 'Ends in 01:27:45', pageRect: { x: 500, y: 1240, width: 120, height: 20 } },
    { text: 'About us', pageRect: { x: 500, y: 1260, width: 60, height: 20 } },
  ],
  visibleText: '',
} as unknown as EvidenceSnapshot;

describe('snapshotToCandidates', () => {
  const c = snapshotToCandidates(snap);

  it('keeps on-screen elements in viewport pixels and drops off-screen ones', () => {
    expect(c.find((x) => x.text === 'Add to cart')).toMatchObject({ x: 900, y: 300, kind: 'button' });
    expect(c.find((x) => x.text === 'Help')).toBeUndefined();
  });

  it('carries checkbox state, strike, countdown and close-button facts', () => {
    expect(c.find((x) => x.kind === 'checkbox')).toMatchObject({ y: 500, states: ['checked'] });
    expect(c.find((x) => x.kind === 'price')?.states).toContain('strikethrough');
    expect(c.find((x) => x.kind === 'timer')?.states).toContain('countdown');
    expect(c.find((x) => x.kind === 'popup')?.states).toContain('close button only 12px');
  });

  it('ignores a thin fixed header and plain text', () => {
    expect(c.some((x) => x.text === 'Site header')).toBe(false);
    expect(c.some((x) => x.text === 'About us')).toBe(false);
  });

  it('feeds plain facts to the model', () => {
    const facts = witnessFactsFrom(candidatesToMarks(c, 1)).join('\n');
    expect(facts).toMatch(/Already ticked/);
    expect(facts).toMatch(/Struck-through/);
    expect(facts).toMatch(/tiny or missing close button/);
  });
});
