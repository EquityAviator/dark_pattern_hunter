import { describe, it, expect } from 'vitest';
import { validateAutoLabel } from '../src/parsing/response-validator.js';

const label = (bbox: [number, number, number, number]) => ({
  category: 'FOMO / Urgency',
  bbox,
  confidence: 0.8,
  evidence: 'Ends in 00:10:00',
});

describe('validateAutoLabel bbox spaces', () => {
  it('pixelXYWH keeps a pixel [x, y, w, h] box as-is on a 1280px screenshot', () => {
    const v = validateAutoLabel(label([400, 200, 300, 50]), 'm', 1280, 720, 'pixelXYWH');
    expect(v?.bbox).toMatchObject({ x: 400, y: 200, width: 300, height: 50 });
  });

  it('auto mode rescales the same box as if it were 0–1000 normalized (why pixelXYWH exists)', () => {
    const v = validateAutoLabel(label([400, 200, 300, 50]), 'm', 1280, 720, 'auto');
    expect(v?.bbox.x).not.toBe(400);
  });

  it('pixelXYWH still clamps to the image bounds', () => {
    const v = validateAutoLabel(label([1200, 700, 300, 100]), 'm', 1280, 720, 'pixelXYWH');
    expect(v?.bbox).toMatchObject({ x: 1200, y: 700, width: 80, height: 20 });
  });

  it('normalized01000 converts corner coordinates', () => {
    const v = validateAutoLabel(label([500, 500, 750, 600]), 'm', 1280, 720, 'normalized01000');
    expect(v?.bbox).toMatchObject({ x: 640, y: 360, width: 320, height: 72 });
  });
});
