import { describe, it, expect } from 'vitest';
import { normalizeCategory } from '../src/normalization/category-normalizer.js';
import { asDarkPatternCategory, isDarkPatternCategory } from '@darkpatternhunter/domain';

describe('normalizeCategory', () => {
  it('returns canonical category for exact match (case-sensitive)', () => {
    const result = normalizeCategory('Nagging');
    expect(result).not.toBeNull();
    expect(result).toBe(asDarkPatternCategory('Nagging'));
  });

  it('returns canonical category for case-insensitive match', () => {
    expect(normalizeCategory('nagging')).not.toBeNull();
    expect(normalizeCategory('NAGGING')).not.toBeNull();
    expect(normalizeCategory('FOMO / URGENCY')).not.toBeNull();
  });

  it('returns canonical category for partial match', () => {
    expect(normalizeCategory('fomo')).not.toBeNull();
    expect(normalizeCategory('FOMO')).not.toBeNull();
  });

  it('maps alternate label "scarcity" → "Scarcity & Popularity"', () => {
    const result = normalizeCategory('scarcity');
    expect(result).not.toBeNull();
    expect(isDarkPatternCategory(result as string)).toBe(true);
    expect(result).toBe(asDarkPatternCategory('Scarcity & Popularity'));
  });

  it('maps alternate label "forced continuity" → "Subscription Trap"', () => {
    const result = normalizeCategory('forced continuity');
    expect(result).toBe(asDarkPatternCategory('Subscription Trap'));
  });

  it('maps alternate label "privacy zuckering" → "Forced Registration"', () => {
    const result = normalizeCategory('privacy zuckering');
    expect(result).toBe(asDarkPatternCategory('Forced Registration'));
  });

  it('maps alternate label "hard to cancel" → "Roach Motel"', () => {
    const result = normalizeCategory('hard to cancel');
    expect(result).toBe(asDarkPatternCategory('Roach Motel'));
  });

  it('returns null for unrecognized category', () => {
    expect(normalizeCategory('not a real category')).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(normalizeCategory('')).toBeNull();
  });
});
