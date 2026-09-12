/**
 * @darkpatternhunter/domain — Confidence scoring types.
 */

import { CONFIDENCE_BANDS } from '../taxonomy/index.js';

export type DetectionConfidence = number & { readonly __brand: 'DetectionConfidence' };

export function asDetectionConfidence(value: number): DetectionConfidence {
  const clamped = Math.max(0, Math.min(1, value));
  return clamped as DetectionConfidence;
}

export type ConfidenceBand = 'UNMISTAKABLE' | 'STRONG' | 'PLAUSIBLE' | 'REJECT';

export function classifyConfidence(confidence: DetectionConfidence): ConfidenceBand {
  const value = confidence as number;
  if (value >= CONFIDENCE_BANDS.UNMISTAKABLE.min) return 'UNMISTAKABLE';
  if (value >= CONFIDENCE_BANDS.STRONG.min) return 'STRONG';
  if (value >= CONFIDENCE_BANDS.PLAUSIBLE.min) return 'PLAUSIBLE';
  return 'REJECT';
}

export function boostConfidence(
  confidence: DetectionConfidence,
  boost: number,
): DetectionConfidence {
  return asDetectionConfidence((confidence as number) + boost);
}

export function meanConfidence(confidences: readonly DetectionConfidence[]): DetectionConfidence {
  if (confidences.length === 0) return asDetectionConfidence(0);
  const sum = confidences.reduce((acc, c) => acc + (c as number), 0);
  return asDetectionConfidence(sum / confidences.length);
}
