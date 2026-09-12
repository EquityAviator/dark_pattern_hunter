import { describe, it, expect } from 'vitest';
import {
  asDetectionConfidence,
  classifyConfidence,
  boostConfidence,
  meanConfidence,
} from '../src/detection/confidence.js';

describe('confidence', () => {
  it('clamps to [0, 1]', () => {
    expect(asDetectionConfidence(-0.5) as number).toBe(0);
    expect(asDetectionConfidence(1.5) as number).toBe(1);
    expect(asDetectionConfidence(0.5) as number).toBe(0.5);
  });

  it('classifyConfidence returns correct bands', () => {
    expect(classifyConfidence(asDetectionConfidence(0.95))).toBe('UNMISTAKABLE');
    expect(classifyConfidence(asDetectionConfidence(0.8))).toBe('STRONG');
    expect(classifyConfidence(asDetectionConfidence(0.6))).toBe('PLAUSIBLE');
    expect(classifyConfidence(asDetectionConfidence(0.3))).toBe('REJECT');
  });

  it('boostConfidence caps at 1.0', () => {
    const boosted = boostConfidence(asDetectionConfidence(0.95), 0.2);
    expect(boosted as number).toBe(1);
  });

  it('boostConfidence does not go negative', () => {
    const boosted = boostConfidence(asDetectionConfidence(0.1), -0.5);
    expect(boosted as number).toBe(0);
  });

  it('meanConfidence computes arithmetic mean', () => {
    const mean = meanConfidence([
      asDetectionConfidence(0.4),
      asDetectionConfidence(0.6),
      asDetectionConfidence(0.8),
    ]);
    expect(mean as number).toBeCloseTo(0.6, 5);
  });

  it('meanConfidence returns 0 for empty array', () => {
    expect(meanConfidence([]) as number).toBe(0);
  });
});
