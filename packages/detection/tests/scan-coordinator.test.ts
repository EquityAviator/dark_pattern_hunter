import { describe, it, expect } from 'vitest';
import type { ViewportCapture, InteractionCandidate } from '@darkpatternhunter/domain';
import { asDetectionConfidence, asDarkPatternCategory } from '@darkpatternhunter/domain';
import type { DetectionInferenceService, DetectionRequest } from '@darkpatternhunter/inference';
import { ScanCoordinator, bboxSpaceForVariant } from '../src/orchestration/scan-coordinator.js';

function capture(index: number, scrollY: number, phase: 'scan' | 'interact' = 'scan'): ViewportCapture {
  return {
    index,
    screenshot: `shot-${index}-${scrollY}`,
    hash: `hash-${index}-${scrollY}-${phase}`,
    scrollY,
    viewport: { width: 1280, height: 720, scrollY, scrollHeight: 5000, devicePixelRatio: 1 },
    size: { width: 1280, height: 720 },
    phase,
    stepLabel: `Viewport ${index + 1}`,
  };
}

function fakeInference(requests: DetectionRequest[]): DetectionInferenceService {
  return {
    async detect(request) {
      requests.push(request);
      return {
        detections: [
          {
            category: asDarkPatternCategory('FOMO / Urgency'),
            bbox: { x: 10 + request.viewportIndex * 200, y: 10, width: 100, height: 40, source: 'vlm' },
            confidence: asDetectionConfidence(0.8),
            severity: 'medium',
            evidence: `timer in viewport ${request.viewportIndex}`,
            location: 'top',
            description: `timer in viewport ${request.viewportIndex}`,
            hasBbox: true,
          },
        ],
        raw: { patterns: [] },
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, latencyMs: 0, modelName: 'fake', provider: 'fake' },
        viewportIndex: request.viewportIndex,
      };
    },
    async verify() {
      throw new Error('not used');
    },
  };
}

describe('ScanCoordinator', () => {
  it('keeps interaction captures in the session with indices after the scan captures', async () => {
    const requests: DetectionRequest[] = [];
    const candidates: InteractionCandidate[] = [
      { selector: '#a', description: 'See more', priority: 'medium', bbox: { x: 0, y: 900, width: 80, height: 30 }, scrollY: 660 },
      { selector: '#b', description: 'Shipping', priority: 'high', bbox: { x: 0, y: 2100, width: 80, height: 30 }, scrollY: 1860 },
    ];
    const capturedAt: Array<{ scrollY: number; index: number }> = [];
    const coordinator = new ScanCoordinator(
      fakeInference(requests),
      async () => ({
        viewportCaptures: [capture(0, 0), capture(1, 648)],
        interactionCandidates: candidates,
        dom: '<body></body>',
      }),
      async () => true,
      async (_tab, scrollY, index) => {
        capturedAt.push({ scrollY, index });
        return capture(index, scrollY, 'interact');
      },
      { promptVariant: 'dataset', maxInteractions: 2 },
    );

    const session = await coordinator.runScan(1, 'https://example.test');

    expect(session.viewportCaptures.map((c) => c.index)).toEqual([0, 1, 2, 3]);
    expect(session.viewportCaptures.map((c) => c.phase)).toEqual(['scan', 'scan', 'interact', 'interact']);
    // Each interaction capture scrolls to its element, not the discovery-time scroll.
    expect(capturedAt).toEqual([
      { scrollY: 660, index: 2 },
      { scrollY: 1860, index: 3 },
    ]);
    // Every detection points at a capture that exists in the session.
    const indices = new Set(session.viewportCaptures.map((c) => c.index));
    expect(session.detections.length).toBeGreaterThan(0);
    for (const d of session.detections) expect(indices.has(d.viewportIndex)).toBe(true);
    // The dataset prompt's pixel [x, y, w, h] boxes are requested as such.
    expect(requests.every((r) => r.bboxSpace === 'pixelXYWH')).toBe(true);
  });
});

describe('bboxSpaceForVariant', () => {
  it('maps each prompt variant to the coordinate space its prompt asks for', () => {
    expect(bboxSpaceForVariant('live-guard')).toBe('normalized01000');
    expect(bboxSpaceForVariant('dataset')).toBe('pixelXYWH');
    expect(bboxSpaceForVariant('viewport')).toBe('pixelXYWH');
    expect(bboxSpaceForVariant('dom-only')).toBe('auto');
  });
});
