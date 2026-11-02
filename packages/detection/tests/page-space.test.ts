import { describe, it, expect } from 'vitest';
import type { DarkPatternDetection, TemporalEvidence } from '@darkpatternhunter/domain';
import { asDetectionConfidence, asDarkPatternCategory } from '@darkpatternhunter/domain';
import { detectionPageBox } from '../src/aggregation/page-space.js';
import { applyTemporalCrossCheck } from '../src/aggregation/temporal-evidence-evaluator.js';
import { applyCrossViewportVerification } from '../src/aggregation/cross-viewport-analyzer.js';

function makeDetection(
  overrides: Partial<DarkPatternDetection> & Pick<DarkPatternDetection, 'bbox'>,
): DarkPatternDetection {
  return {
    id: Math.random().toString(36).slice(2),
    category: asDarkPatternCategory('FOMO / Urgency'),
    confidence: asDetectionConfidence(0.8),
    severity: 'medium',
    evidence: 'Ends in 00:10:00',
    location: 'test',
    description: 'test',
    counterMeasure: 'test',
    source: 'vlm',
    verificationStatus: 'auto',
    viewportIndex: 0,
    scanSessionId: 'test',
    supportingEvidence: [],
    model: 'test',
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

function temporalWithTimer(x: number, y: number, width: number, height: number): TemporalEvidence {
  return {
    kind: 'temporal',
    collectedAt: new Date().toISOString(),
    observedDurationMs: 4000,
    tickingTimers: [{ bbox: { x, y, width, height, source: 'dom' }, text: '00:10:00', changeCount: 4 }],
    naggingPopups: [],
  };
}

describe('detectionPageBox', () => {
  it('maps image pixels to page CSS pixels using scale and scroll', () => {
    const d = makeDetection({
      bbox: { x: 200, y: 100, width: 300, height: 60, source: 'vlm' },
      captureContext: { scrollY: 1500, devicePixelRatio: 2, imageWidth: 2560, imageHeight: 1440 },
    });
    expect(detectionPageBox(d)).toMatchObject({ x: 100, y: 1550, width: 150, height: 30 });
  });

  it('returns the bbox unchanged without a capture context', () => {
    const bbox = { x: 10, y: 20, width: 30, height: 40, source: 'vlm' as const };
    expect(detectionPageBox(makeDetection({ bbox }))).toBe(bbox);
  });
});

describe('applyTemporalCrossCheck (page space)', () => {
  it('confirms a timer seen in a scrolled viewport', () => {
    // Timer sits at page y=2000; viewport captured at scrollY=1800 shows it at y=200.
    const d = makeDetection({
      viewportIndex: 2,
      bbox: { x: 100, y: 200, width: 200, height: 40, source: 'vlm' },
      captureContext: { scrollY: 1800, devicePixelRatio: 1, imageWidth: 1280, imageHeight: 720 },
    });
    const [out] = applyTemporalCrossCheck([d], temporalWithTimer(100, 2000, 200, 40));
    expect(out.temporalConfirmed).toBe(true);
    expect(out.confidence as number).toBeCloseTo(0.85);
  });

  it('does not confirm a box that only overlaps in viewport space', () => {
    // Same viewport-relative box as the timer's page box, but scrolled away.
    const d = makeDetection({
      viewportIndex: 2,
      bbox: { x: 100, y: 2000 - 1800, width: 200, height: 40, source: 'vlm' },
      captureContext: { scrollY: 0, devicePixelRatio: 1, imageWidth: 1280, imageHeight: 720 },
    });
    const [out] = applyTemporalCrossCheck([d], temporalWithTimer(100, 2000, 200, 40));
    expect(out.temporalConfirmed).toBe(false);
  });
});

describe('applyCrossViewportVerification (page space)', () => {
  it('uses real scroll offsets, not a fixed 720px viewport height', () => {
    // Two viewports 600px apart (not 720): page y of both boxes is 900.
    const a = makeDetection({
      viewportIndex: 1,
      bbox: { x: 0, y: 300, width: 100, height: 40, source: 'vlm' },
      captureContext: { scrollY: 600, devicePixelRatio: 1, imageWidth: 1280, imageHeight: 600 },
    });
    const b = makeDetection({
      viewportIndex: 2,
      bbox: { x: 0, y: -300 + 300, width: 100, height: 40, source: 'vlm' },
      captureContext: { scrollY: 900, devicePixelRatio: 1, imageWidth: 1280, imageHeight: 600 },
    });
    const out = applyCrossViewportVerification([a, b]);
    expect(out[0].confidence as number).toBeCloseTo(0.9);
    expect(out[1].confidence as number).toBeCloseTo(0.9);
  });

  it('does not boost detections far apart on the page', () => {
    const a = makeDetection({
      viewportIndex: 0,
      bbox: { x: 0, y: 100, width: 100, height: 40, source: 'vlm' },
      captureContext: { scrollY: 0, devicePixelRatio: 1, imageWidth: 1280, imageHeight: 720 },
    });
    const b = makeDetection({
      viewportIndex: 1,
      bbox: { x: 0, y: 100, width: 100, height: 40, source: 'vlm' },
      captureContext: { scrollY: 2000, devicePixelRatio: 1, imageWidth: 1280, imageHeight: 720 },
    });
    const out = applyCrossViewportVerification([a, b]);
    expect(out[0].confidence as number).toBeCloseTo(0.8);
    expect(out[1].confidence as number).toBeCloseTo(0.8);
  });
});
