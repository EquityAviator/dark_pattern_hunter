import { describe, it, expect } from 'vitest';
import {
  DARK_PATTERN_TAXONOMY,
  TAXONOMY_ENTRIES,
  ALTERNATE_LABEL_MAP,
  asDarkPatternCategory,
  isDarkPatternCategory,
  getTaxonomyEntry,
  getTaxonomyEntryById,
  getCounterMeasure,
  TAXONOMY_VERSION,
} from '../src/taxonomy/index.js';

describe('taxonomy', () => {
  it('has exactly 18 categories', () => {
    expect(DARK_PATTERN_TAXONOMY).toHaveLength(18);
    expect(TAXONOMY_ENTRIES).toHaveLength(18);
  });

  it('categories have unique labels and ids', () => {
    const labels = new Set(TAXONOMY_ENTRIES.map((e) => e.label));
    const ids = new Set(TAXONOMY_ENTRIES.map((e) => e.id));
    expect(labels.size).toBe(18);
    expect(ids.size).toBe(18);
  });

  it('ids are 1-18 contiguous', () => {
    const ids = TAXONOMY_ENTRIES.map((e) => e.id).sort((a, b) => a - b);
    expect(ids).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
  });

  it('every entry has non-empty definition, counterMeasure, and detectionHints', () => {
    for (const entry of TAXONOMY_ENTRIES) {
      expect(entry.definition.length).toBeGreaterThan(10);
      expect(entry.counterMeasure.length).toBeGreaterThan(10);
      expect(entry.detectionHints.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('isDarkPatternCategory returns true for canonical labels', () => {
    expect(isDarkPatternCategory('Nagging')).toBe(true);
    expect(isDarkPatternCategory('FOMO / Urgency')).toBe(true);
    expect(isDarkPatternCategory('Gamification Pressure')).toBe(true);
  });

  it('isDarkPatternCategory returns false for alternate labels', () => {
    expect(isDarkPatternCategory('scarcity')).toBe(false);
    expect(isDarkPatternCategory('forced continuity')).toBe(false);
  });

  it('asDarkPatternCategory throws for invalid labels', () => {
    expect(() => asDarkPatternCategory('not a category')).toThrow();
  });

  it('alternate label map covers known variants', () => {
    expect(ALTERNATE_LABEL_MAP['scarcity']).toBe('Scarcity & Popularity');
    expect(ALTERNATE_LABEL_MAP['forced continuity']).toBe('Subscription Trap');
    expect(ALTERNATE_LABEL_MAP['privacy zuckering']).toBe('Forced Registration');
    expect(ALTERNATE_LABEL_MAP['hard to cancel']).toBe('Roach Motel');
    expect(ALTERNATE_LABEL_MAP['bait and switch']).toBe('Misdirection');
    expect(ALTERNATE_LABEL_MAP['visual interference']).toBe('Interface Interference');
  });

  it('getTaxonomyEntry returns entry by label', () => {
    const entry = getTaxonomyEntry(asDarkPatternCategory('FOMO / Urgency'));
    expect(entry.id).toBe(3);
    expect(entry.label).toBe('FOMO / Urgency');
  });

  it('getTaxonomyEntryById returns entry by numeric id', () => {
    const entry = getTaxonomyEntryById(1);
    expect(entry.label).toBe('Nagging');
  });

  it('getCounterMeasure returns the counter-measure text', () => {
    const cm = getCounterMeasure(asDarkPatternCategory('Nagging'));
    expect(cm.length).toBeGreaterThan(20);
    expect(cm.toLowerCase()).toContain('close');
  });

  it('TAXONOMY_VERSION is a semver string', () => {
    expect(TAXONOMY_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
