import { describe, it, expect } from 'vitest';
import { applyNMS, DEFAULT_IOU_THRESHOLD } from '../src/aggregation/non-max-suppression.js';
import type { BoundingBox, DetectionConfidence, DarkPatternDetection } from '@darkpatternhunter/domain';
import { asDetectionConfidence, asDarkPatternCategory } from '@darkpatternhunter/domain';

function makeDetection(
  x: number, y: number, w: number, h: number, confidence: number, category = 'Nagging' as const,
): DarkPatternDetection {
  return {
    id: `${x}-${y}-${w}-${h}`,
    category: asDarkPatternCategory(category),
    bbox: { x, y, width: w, height: h, source: 'vlm' },
    confidence: asDetectionConfidence(confidence),
    severity: 'medium',
    evidence: `evidence-${x}-${y}`,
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
  };
}

describe('non-max-suppression', () => {
  it('returns empty array for empty input', () => {
    expect(applyNMS([])).toEqual([]);
  });

  it('returns single detection unchanged', () => {
    const d = makeDetection(0, 0, 100, 100, 0.9);
    const result = applyNMS([d]);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(d);
  });

  it('keeps highest-confidence detection when two overlap (IoU >= 0.5)', () => {
    const d1 = makeDetection(0, 0, 100, 100, 0.7);
    const d2 = makeDetection(0, 0, 100, 100, 0.9); // Same bbox, higher confidence.
    const result = applyNMS([d1, d2]);
    expect(result).toHaveLength(1);
    expect(result[0].confidence as number).toBe(0.9);
  });

  it('keeps both detections when they do not overlap', () => {
    const d1 = makeDetection(0, 0, 100, 100, 0.9);
    const d2 = makeDetection(500, 500, 100, 100, 0.8);
    const result = applyNMS([d1, d2]);
    expect(result).toHaveLength(2);
  });

  it('suppresses detections with IoU >= threshold', () => {
    // Two 100x100 boxes side by side overlapping 50x100 → IoU = 0.333.
    // With threshold 0.3, the second should be suppressed.
    const d1 = makeDetection(0, 0, 100, 100, 0.9);
    const d2 = makeDetection(50, 0, 100, 100, 0.7);
    const result = applyNMS([d1, d2], 0.3);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(d1);
  });

  it('keeps detections with IoU < threshold', () => {
    // Two 100x100 boxes side by side overlapping 50x100 → IoU = 0.333.
    // With threshold 0.5, the second should NOT be suppressed.
    const d1 = makeDetection(0, 0, 100, 100, 0.9);
    const d2 = makeDetection(50, 0, 100, 100, 0.7);
    const result = applyNMS([d1, d2], 0.5);
    expect(result).toHaveLength(2);
  });

  it('respects maxPatterns limit', () => {
    const detections = [
      makeDetection(0, 0, 100, 100, 0.9),
      makeDetection(500, 0, 100, 100, 0.8),
      makeDetection(1000, 0, 100, 100, 0.7),
      makeDetection(1500, 0, 100, 100, 0.6),
      makeDetection(2000, 0, 100, 100, 0.5),
      makeDetection(2500, 0, 100, 100, 0.4),
    ];
    const result = applyNMS(detections, 0.5, 3);
    expect(result).toHaveLength(3);
    expect(result[0].confidence as number).toBe(0.9);
    expect(result[1].confidence as number).toBe(0.8);
    expect(result[2].confidence as number).toBe(0.7);
  });

  it('DEFAULT_IOU_THRESHOLD is 0.5', () => {
    expect(DEFAULT_IOU_THRESHOLD).toBe(0.5);
  });
});
