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
  it('has exactly 19 categories', () => {
    expect(DARK_PATTERN_TAXONOMY).toHaveLength(19);
    expect(TAXONOMY_ENTRIES).toHaveLength(19);
  });

  it('taxonomy 2.0: Forced Action keeps id 17, Preselection is id 19', () => {
    expect(TAXONOMY_VERSION).toBe('2.0.0');
    expect(getTaxonomyEntryById(17).label).toBe('Forced Action');
    expect(getTaxonomyEntryById(19).label).toBe('Preselection');
    expect(DARK_PATTERN_TAXONOMY.indexOf('Forced Action')).toBe(16);
    expect(ALTERNATE_LABEL_MAP['forced registration']).toBe('Forced Action');
    expect(ALTERNATE_LABEL_MAP['pre-ticked']).toBe('Preselection');
  });

  it('categories have unique labels and ids', () => {
    const labels = new Set(TAXONOMY_ENTRIES.map((e) => e.label));
    const ids = new Set(TAXONOMY_ENTRIES.map((e) => e.id));
    expect(labels.size).toBe(19);
    expect(ids.size).toBe(19);
  });

  it('ids are 1-19 contiguous and follow the label order', () => {
    const ids = TAXONOMY_ENTRIES.map((e) => e.id).sort((a, b) => a - b);
    expect(ids).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
    TAXONOMY_ENTRIES.forEach((e) => expect(DARK_PATTERN_TAXONOMY[e.id - 1]).toBe(e.label));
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
    expect(ALTERNATE_LABEL_MAP['privacy zuckering']).toBe('Forced Action');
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

describe('crosswalk and language', () => {
  it('maps every category to a CCPA type and Mathur category (or null)', async () => {
    const { CATEGORY_CROSSWALK, CCPA_TYPES, MATHUR_CATEGORIES } = await import('../src/taxonomy/index.js');
    for (const c of DARK_PATTERN_TAXONOMY) {
      const m = CATEGORY_CROSSWALK[c];
      expect(m, c).toBeDefined();
      if (m.ccpa) expect(CCPA_TYPES).toContain(m.ccpa);
      if (m.mathur) expect(MATHUR_CATEGORIES).toContain(m.mathur);
    }
  });

  it('detects English, Urdu and Roman Urdu', async () => {
    const { detectLanguage } = await import('../src/utils/language.js');
    expect(detectLanguage('Only 3 left in stock')).toBe('en');
    expect(detectLanguage('صرف 3 باقی ہیں')).toBe('ur');
    expect(detectLanguage('Sirf 3 baqi hain')).toBe('roman');
    expect(detectLanguage('Flash sale ends in صرف آج')).toBe('mixed');
  });
});
