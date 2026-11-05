import { describe, it, expect } from 'vitest';
import { DetectionCache, buildCacheKey } from '../src/cache/detection-cache.js';
import type { DarkPatternDetection } from '@darkpatternhunter/domain';
import { TAXONOMY_VERSION, asDarkPatternCategory, asDetectionConfidence } from '@darkpatternhunter/domain';

function makeDetection(category: string, confidence: number): DarkPatternDetection {
  return {
    id: `test-${category}-${confidence}`,
    category: asDarkPatternCategory(category as 'Nagging'),
    bbox: { x: 0, y: 0, width: 100, height: 100, source: 'vlm' },
    confidence: asDetectionConfidence(confidence),
    severity: 'medium',
    evidence: 'test',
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

describe('DetectionCache', () => {
  it('returns null for cache miss', () => {
    const cache = new DetectionCache();
    const key = buildCacheKey('hash1', '1.0', 'gpt-4o');
    expect(cache.get(key)).toBeNull();
  });

  it('stores and retrieves entries', () => {
    const cache = new DetectionCache();
    const key = buildCacheKey('hash1', '1.0', 'gpt-4o');
    const entry = {
      screenshotHash: 'hash1',
      promptVersion: '1.0',
      taxonomyVersion: TAXONOMY_VERSION,
      modelName: 'gpt-4o',
      detections: [makeDetection('Nagging', 0.9)],
      cachedAt: new Date().toISOString(),
    };
    cache.set(entry);
    const retrieved = cache.get(key);
    expect(retrieved).not.toBeNull();
    expect(retrieved?.detections).toHaveLength(1);
    expect(retrieved?.detections[0].category).toBe('Nagging');
  });

  it('distinguishes entries by model name', () => {
    const cache = new DetectionCache();
    cache.set({
      screenshotHash: 'hash1',
      promptVersion: '1.0',
      taxonomyVersion: TAXONOMY_VERSION,
      modelName: 'gpt-4o',
      detections: [makeDetection('Nagging', 0.9)],
      cachedAt: new Date().toISOString(),
    });
    cache.set({
      screenshotHash: 'hash1',
      promptVersion: '1.0',
      taxonomyVersion: TAXONOMY_VERSION,
      modelName: 'claude-3',
      detections: [makeDetection('FOMO / Urgency', 0.8)],
      cachedAt: new Date().toISOString(),
    });
    const gpt = cache.get(buildCacheKey('hash1', '1.0', 'gpt-4o'));
    const claude = cache.get(buildCacheKey('hash1', '1.0', 'claude-3'));
    expect(gpt?.detections[0].category).toBe('Nagging');
    expect(claude?.detections[0].category).toBe('FOMO / Urgency');
  });

  it('evicts oldest entries when over capacity', () => {
    const cache = new DetectionCache(3);
    for (let i = 0; i < 5; i++) {
      cache.set({
        screenshotHash: `hash${i}`,
        promptVersion: '1.0',
        taxonomyVersion: TAXONOMY_VERSION,
        modelName: 'gpt-4o',
        detections: [],
        cachedAt: new Date().toISOString(),
      });
    }
    expect(cache.size()).toBe(3);
    // hash0, hash1 should have been evicted (LRU).
    expect(cache.get(buildCacheKey('hash0', '1.0', 'gpt-4o'))).toBeNull();
    expect(cache.get(buildCacheKey('hash1', '1.0', 'gpt-4o'))).toBeNull();
    // hash2, hash3, hash4 should still be present.
    expect(cache.get(buildCacheKey('hash2', '1.0', 'gpt-4o'))).not.toBeNull();
    expect(cache.get(buildCacheKey('hash4', '1.0', 'gpt-4o'))).not.toBeNull();
  });

  it('clear() removes all entries', () => {
    const cache = new DetectionCache();
    cache.set({
      screenshotHash: 'hash1',
      promptVersion: '1.0',
      taxonomyVersion: TAXONOMY_VERSION,
      modelName: 'gpt-4o',
      detections: [],
      cachedAt: new Date().toISOString(),
    });
    expect(cache.size()).toBe(1);
    cache.clear();
    expect(cache.size()).toBe(0);
  });
});
