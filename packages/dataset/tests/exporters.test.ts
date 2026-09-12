import { describe, it, expect } from 'vitest';
import { exportAsJSON, exportAsJSONL, exportTrainingLabelsAsJSONL, exportAsTrainingJSON } from '../src/export/json.js';
import { exportAsCOCO, exportAsCOCOJSON } from '../src/export/coco.js';
import { exportAsYOLO } from '../src/export/yolo.js';
import { exportAsUITarsJSONL } from '../src/export/ui-tars.js';
import type { DatasetEntry, DarkPatternDetection, ViewportCapture } from '@darkpatternhunter/domain';
import { asDarkPatternCategory, asDetectionConfidence, DATASET_SCHEMA_VERSION, TAXONOMY_VERSION } from '@darkpatternhunter/domain';

function makeDetection(category: string, viewportIndex: number, confidence = 0.85): DarkPatternDetection {
  return {
    id: `det-${category}-${viewportIndex}`,
    category: asDarkPatternCategory(category as 'Nagging'),
    bbox: { x: 100, y: 100, width: 200, height: 100, source: 'vlm' },
    confidence: asDetectionConfidence(confidence),
    severity: 'medium',
    evidence: 'test evidence',
    location: 'top-right',
    description: 'test description',
    counterMeasure: 'test counter-measure',
    source: 'vlm',
    verificationStatus: 'auto',
    viewportIndex,
    scanSessionId: 'test-session',
    supportingEvidence: [],
    model: 'gpt-4o',
    createdAt: new Date().toISOString(),
  };
}

function makeViewport(index: number): ViewportCapture {
  return {
    index,
    screenshot: `base64-data-${index}`,
    hash: `hash-${index}`,
    scrollY: index * 720,
    viewport: { width: 1280, height: 720, scrollY: index * 720, scrollHeight: 5000, devicePixelRatio: 1 },
    size: { width: 1280, height: 720 },
    phase: 'scan',
    stepLabel: `Viewport ${index + 1}`,
  };
}

function makeEntry(overrides: Partial<DatasetEntry> = {}): DatasetEntry {
  return {
    id: 'test-entry-1',
    url: 'https://example.com',
    capturedAt: new Date().toISOString(),
    timestampMs: Date.now(),
    status: 'auto',
    pageTitle: 'Test Page',
    userAgent: 'TestAgent/1.0',
    thumbnail: 'thumbnail-base64',
    viewportScreenshots: [makeViewport(0), makeViewport(1)],
    detections: [
      makeDetection('Nagging', 0),
      makeDetection('FOMO / Urgency', 1),
    ],
    metadata: {
      agentLoop: { steps: ['scan', 'detect'], screenshotCount: 2, viewportCount: 2, interactionCount: 0, usedVision: true },
      researchContext: ['test'],
      userAgent: 'TestAgent/1.0',
      pageTitle: 'Test Page',
    },
    schemaVersion: DATASET_SCHEMA_VERSION,
    taxonomyVersion: TAXONOMY_VERSION,
    ...overrides,
  };
}

describe('json exporters', () => {
  it('exportAsJSON produces valid JSON array', () => {
    const json = exportAsJSON([makeEntry()]);
    const parsed = JSON.parse(json);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe('test-entry-1');
  });

  it('exportAsJSONL produces one JSON per line', () => {
    const jsonl = exportAsJSONL([makeEntry(), makeEntry({ id: 'test-entry-2' })]);
    const lines = jsonl.split('\n');
    expect(lines).toHaveLength(2);
    JSON.parse(lines[0]); // should not throw
    JSON.parse(lines[1]);
  });

  it('exportTrainingLabelsAsJSONL produces one JSON per label', () => {
    const entry = makeEntry();
    const labels = entry.detections.map((d) => ({
      entryId: entry.id,
      url: entry.url,
      viewportIndex: d.viewportIndex,
      category: d.category,
      severity: d.severity,
      confidence: d.confidence as number,
      bbox: d.bbox,
      bboxSource: 'vlm' as const,
      labelSource: 'auto' as const,
      evidence: d.evidence,
      location: d.location,
      description: d.description,
    }));
    const jsonl = exportTrainingLabelsAsJSONL(labels);
    expect(jsonl.split('\n')).toHaveLength(2);
  });

  it('exportAsTrainingJSON uses dph-training-v1 schema', () => {
    const json = exportAsTrainingJSON([makeEntry()]);
    const parsed = JSON.parse(json);
    expect(parsed.schema).toBe('dph-training-v1');
    expect(parsed.version).toBe('1.0');
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0].labels).toHaveLength(2);
  });
});

describe('coco exporter', () => {
  it('produces valid COCO structure with 18 categories', () => {
    const coco = exportAsCOCO([makeEntry()]);
    expect(coco.categories).toHaveLength(18);
    expect(coco.images.length).toBeGreaterThan(0);
    expect(coco.annotations.length).toBeGreaterThan(0);
  });

  it('assigns correct category ids', () => {
    const coco = exportAsCOCO([makeEntry()]);
    const naggingCat = coco.categories.find((c) => c.name === 'Nagging');
    expect(naggingCat?.id).toBe(1);
    const fomoCat = coco.categories.find((c) => c.name === 'FOMO / Urgency');
    expect(fomoCat?.id).toBe(3);
  });

  it('exportAsCOCOJSON produces valid JSON', () => {
    const json = exportAsCOCOJSON([makeEntry()]);
    const parsed = JSON.parse(json);
    expect(parsed.images).toBeDefined();
    expect(parsed.annotations).toBeDefined();
    expect(parsed.categories).toBeDefined();
  });
});

describe('yolo exporter', () => {
  it('produces labels for each viewport image', () => {
    const yolo = exportAsYOLO([makeEntry()]);
    expect(Object.keys(yolo.labelsByImage).length).toBeGreaterThan(0);
    expect(yolo.classesFile).toContain('Nagging');
    expect(yolo.dataYaml).toContain('nc: 18');
  });

  it('label format is "class_id cx cy w h" (all normalized)', () => {
    const yolo = exportAsYOLO([makeEntry()]);
    for (const lines of Object.values(yolo.labelsByImage)) {
      for (const line of lines) {
        const parts = line.split(' ');
        expect(parts).toHaveLength(5);
        const classId = Number(parts[0]);
        expect(classId).toBeGreaterThanOrEqual(1);
        expect(classId).toBeLessThanOrEqual(18);
        for (let i = 1; i < 5; i++) {
          const val = Number(parts[i]);
          expect(val).toBeGreaterThanOrEqual(0);
          expect(val).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});

describe('ui-tars exporter', () => {
  it('produces one JSONL line per viewport', () => {
    const jsonl = exportAsUITarsJSONL([makeEntry()]);
    const lines = jsonl.split('\n');
    expect(lines).toHaveLength(2); // 2 viewports
    const parsed = JSON.parse(lines[0]);
    expect(parsed.image_id).toBe(1);
    expect(parsed.annotations).toBeDefined();
  });
});
