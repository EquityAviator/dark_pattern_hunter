import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import { TAXONOMY_ENTRIES } from '@darkpatternhunter/domain';
import {
  type DetectionInferenceService,
  type DetectionRequest,
  type DetectionResponse,
  ThinkingTruncatedError,
} from '@darkpatternhunter/inference';
import { describe, expect, it } from 'vitest';
import {
  createBudgetedDetectionService,
  pageTextFromHtml,
} from './visionBudget';

// A local model on an 8K window (unreachable server: the reported window is the cached one).
const model = {
  provider: 'lmstudio',
  modelName: 'qwen3.5-9b-moq',
  baseUrl: 'http://127.0.0.1:9/v1',
  contextTokens: 8192,
  maxTokens: 4096,
  temperature: 0.1,
  supportsImages: true,
} as unknown as DPHModelConfig;

const request = (dom = '<div>Only 2 left!</div>'): DetectionRequest =>
  ({
    screenshot: 'aGVsbG8=',
    dom,
    url: 'https://shop.example/p/1',
    viewportIndex: 0,
    imageWidth: 800,
    imageHeight: 600,
    language: 'english',
    promptVariant: 'dataset',
    bboxSpace: 'pixelXYWH',
    taxonomy: TAXONOMY_ENTRIES,
    scanSessionId: 's1',
    modelConfig: model,
  }) as unknown as DetectionRequest;

const answer = (category: string): DetectionResponse =>
  ({
    detections: [
      {
        category,
        bbox: { x: 10, y: 20, width: 30, height: 40 },
        confidence: 0.9,
        severity: 'medium',
        evidence: 'Only 2 left!',
        location: 'price block',
        description: 'stock claim',
        hasBbox: true,
      },
    ],
    raw: {},
    usage: {
      promptTokens: 100,
      completionTokens: 50,
      totalTokens: 150,
      latencyMs: 1,
      modelName: 'm',
      provider: 'p',
    },
    viewportIndex: 0,
  }) as unknown as DetectionResponse;

function fakeService(
  behaviour: (req: DetectionRequest) => DetectionResponse,
): DetectionInferenceService & { seen: DetectionRequest[] } {
  const seen: DetectionRequest[] = [];
  return {
    seen,
    async detect(req) {
      seen.push(req);
      return behaviour(req);
    },
    async verify() {
      throw new Error('not used');
    },
  };
}

describe('pageTextFromHtml', () => {
  it('keeps visible text and drops markup, scripts and styles', () => {
    const text = pageTextFromHtml(
      '<style>.a{}</style><div class="x">Only <b>2</b> left&nbsp;!</div><script>x()</script><p>Rs. 999</p>',
    );
    expect(text).toBe('Only 2 left !\nRs. 999');
  });
});

describe('createBudgetedDetectionService', () => {
  it('trims the page text on a compact window', async () => {
    const inner = fakeService(() => answer('Scarcity & Popularity'));
    const { service } = await createBudgetedDetectionService(inner, model);
    await service.detect(request(`<div>${'word '.repeat(2000)}</div>`));
    expect(inner.seen[0].dom!.length).toBeLessThanOrEqual(1200);
    expect(inner.seen[0].dom).not.toContain('<div>');
  });

  it('falls back to category batches when the full question runs out of room', async () => {
    const inner = fakeService((req) => {
      if (req.taxonomy.length === TAXONOMY_ENTRIES.length)
        throw new ThinkingTruncatedError('ran out');
      return answer(req.taxonomy[0].label);
    });
    const { service, report } = await createBudgetedDetectionService(
      inner,
      model,
    );
    const res = await service.detect(request());
    expect(res.detections.length).toBe(3); // one per batch
    expect(report().batchedViewports).toBe(1);
    expect(report().failed).toEqual([]);
  });

  it('skips a viewport that still fails, and keeps the first error', async () => {
    const inner = fakeService(() => {
      throw new Error('server closed the connection');
    });
    const { service, report, firstError } =
      await createBudgetedDetectionService(inner, model);
    const res = await service.detect(request());
    expect(res.detections).toEqual([]);
    expect(report().failed).toHaveLength(1);
    expect(String(firstError())).toContain('server closed the connection');
  });

  it('rethrows errors the caller marks as fatal (image fallback)', async () => {
    const inner = fakeService(() => {
      throw new Error('image input is not supported');
    });
    const { service } = await createBudgetedDetectionService(inner, model, {
      isFatal: () => true,
    });
    await expect(service.detect(request())).rejects.toThrow(
      'image input is not supported',
    );
  });
});
