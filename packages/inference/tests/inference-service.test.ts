import { describe, it, expect } from 'vitest';
import { createInferenceService } from '../src/inference-service.js';
import type { InferenceProvider, ProviderChatRequest, ProviderChatResponse } from '../src/providers/provider.js';
import { RateLimiter } from '../src/rate-limiter.js';
import { TAXONOMY_ENTRIES } from '@darkpatternhunter/domain';
import type { DPHModelConfig } from '@darkpatternhunter/configuration';

const SAMPLE_SCREENSHOT = 'data:image/png;base64,iVBORw0KGgoAAAANS=';

function makeModelConfig(overrides: Partial<DPHModelConfig> = {}): DPHModelConfig {
  return {
    provider: 'openai',
    modelName: 'gpt-4o',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'test-key',
    maxTokens: 2048,
    temperature: 0.1,
    supportsImages: true,
    ...overrides,
  };
}

/**
 * A mock provider that returns a canned response. Useful for end-to-end tests
 * of the inference service without hitting real AI APIs.
 */
function mockProvider(response: ProviderChatResponse): InferenceProvider {
  const calls: ProviderChatRequest[] = [];
  return {
    name: 'mock',
    async chat(request: ProviderChatRequest): Promise<ProviderChatResponse> {
      calls.push(request);
      return response;
    },
    // Expose calls for assertions (not part of the interface).
    _calls: calls,
  } as unknown as InferenceProvider;
}

describe('inference-service — end-to-end with mocked provider', () => {
  it('detect() parses patterns from provider response', async () => {
    const mockResponse: ProviderChatResponse = {
      content: JSON.stringify({
        patterns: [
          {
            category: 'Nagging',
            bbox: [100, 200, 300, 400],
            confidence: 0.85,
            evidence: 'Popup with no close button',
            location: 'Center modal',
            description: 'Modal blocks page interaction',
            severity: 'high',
          },
          {
            category: 'FOMO / Urgency',
            bbox: [500, 600, 700, 800],
            confidence: 0.92,
            evidence: 'Sale ends in 5:00',
            location: 'Top banner',
            description: 'Countdown timer',
            severity: 'medium',
          },
        ],
      }),
      usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
      modelName: 'gpt-4o',
      latencyMs: 1234,
    };

    const provider = mockProvider(mockResponse);
    const rateLimiter = new RateLimiter(makeModelConfig(), {
      nowImpl: () => 0,
      sleepImpl: async () => {},
    });
    const service = createInferenceService(makeModelConfig(), { provider, rateLimiter });

    const response = await service.detect({
      screenshot: SAMPLE_SCREENSHOT,
      dom: '<div>sample</div>',
      viewportIndex: 0,
      // Use image dimensions below the 1200px normalized-detection threshold
      // so bbox [100, 200, 300, 400] is interpreted as absolute pixels [x, y, w, h].
      imageWidth: 1000,
      imageHeight: 800,
      language: 'english',
      promptVariant: 'viewport',
      taxonomy: TAXONOMY_ENTRIES,
      scanSessionId: 'test-session',
      modelConfig: makeModelConfig(),
    });

    expect(response.detections).toHaveLength(2);
    expect(response.detections[0].category).toBe('Nagging');
    expect(response.detections[0].bbox.x).toBe(100);
    expect(response.detections[0].bbox.y).toBe(200);
    expect(response.detections[0].bbox.width).toBe(300);
    expect(response.detections[0].bbox.height).toBe(400);
    expect(response.detections[0].confidence as number).toBe(0.85);
    expect(response.detections[0].severity).toBe('high');

    expect(response.usage.promptTokens).toBe(100);
    expect(response.usage.completionTokens).toBe(50);
    expect(response.usage.totalTokens).toBe(150);
    expect(response.usage.latencyMs).toBe(1234);
    expect(response.usage.modelName).toBe('gpt-4o');
    expect(response.usage.provider).toBe('mock');

    expect(response.viewportIndex).toBe(0);
  });

  it('detect() filters out low-confidence detections (< 0.5)', async () => {
    const mockResponse: ProviderChatResponse = {
      content: JSON.stringify({
        patterns: [
          {
            category: 'Nagging',
            bbox: [100, 200, 300, 400],
            confidence: 0.3, // Below threshold.
            evidence: 'low confidence popup',
          },
          {
            category: 'FOMO / Urgency',
            bbox: [500, 600, 700, 800],
            confidence: 0.85, // Above threshold.
            evidence: 'Sale ends in 5:00',
          },
        ],
      }),
      usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
      modelName: 'gpt-4o',
      latencyMs: 500,
    };

    const provider = mockProvider(mockResponse);
    const rateLimiter = new RateLimiter(makeModelConfig(), {
      nowImpl: () => 0,
      sleepImpl: async () => {},
    });
    const service = createInferenceService(makeModelConfig(), { provider, rateLimiter });

    const response = await service.detect({
      screenshot: SAMPLE_SCREENSHOT,
      imageWidth: 1920,
      imageHeight: 1080,
      language: 'english',
      promptVariant: 'viewport',
      taxonomy: TAXONOMY_ENTRIES,
      scanSessionId: 'test-session',
      modelConfig: makeModelConfig(),
      viewportIndex: 0,
    });

    expect(response.detections).toHaveLength(1);
    expect(response.detections[0].category).toBe('FOMO / Urgency');
  });

  it('detect() normalizes alternate category labels', async () => {
    const mockResponse: ProviderChatResponse = {
      content: JSON.stringify({
        patterns: [
          {
            category: 'scarcity', // Alternate label — should map to "Scarcity & Popularity".
            bbox: [100, 200, 300, 400],
            confidence: 0.85,
            evidence: 'Only 2 left!',
          },
        ],
      }),
      usage: {},
      modelName: 'gpt-4o',
      latencyMs: 100,
    };

    const provider = mockProvider(mockResponse);
    const rateLimiter = new RateLimiter(makeModelConfig(), {
      nowImpl: () => 0,
      sleepImpl: async () => {},
    });
    const service = createInferenceService(makeModelConfig(), { provider, rateLimiter });

    const response = await service.detect({
      screenshot: SAMPLE_SCREENSHOT,
      imageWidth: 1920,
      imageHeight: 1080,
      language: 'english',
      promptVariant: 'viewport',
      taxonomy: TAXONOMY_ENTRIES,
      scanSessionId: 'test-session',
      modelConfig: makeModelConfig(),
      viewportIndex: 0,
    });

    expect(response.detections).toHaveLength(1);
    expect(response.detections[0].category).toBe('Scarcity & Popularity');
  });

  it('detect() handles empty patterns array', async () => {
    const mockResponse: ProviderChatResponse = {
      content: '{"patterns": []}',
      usage: {},
      modelName: 'gpt-4o',
      latencyMs: 100,
    };

    const provider = mockProvider(mockResponse);
    const rateLimiter = new RateLimiter(makeModelConfig(), {
      nowImpl: () => 0,
      sleepImpl: async () => {},
    });
    const service = createInferenceService(makeModelConfig(), { provider, rateLimiter });

    const response = await service.detect({
      screenshot: SAMPLE_SCREENSHOT,
      imageWidth: 1920,
      imageHeight: 1080,
      language: 'english',
      promptVariant: 'viewport',
      taxonomy: TAXONOMY_ENTRIES,
      scanSessionId: 'test-session',
      modelConfig: makeModelConfig(),
      viewportIndex: 0,
    });

    expect(response.detections).toHaveLength(0);
    expect(response.raw.patterns).toEqual([]);
  });

  it('detect() handles 0-1000 normalized bbox heuristics (large image)', async () => {
    // All coords <= 1000 with image > 1200px → interpreted as normalized 0-1000.
    // bbox [500, 500, 1000, 1000] with width > x and height > y → [xmin, ymin, xmax, ymax] normalized.
    // Image 2000x2000 → pixel coords: [1000, 1000, 2000, 2000] → [x=1000, y=1000, w=1000, h=1000]
    const mockResponse: ProviderChatResponse = {
      content: JSON.stringify({
        patterns: [
          {
            category: 'Nagging',
            bbox: [500, 500, 1000, 1000],
            confidence: 0.85,
            evidence: 'Popup',
          },
        ],
      }),
      usage: {},
      modelName: 'gpt-4o',
      latencyMs: 100,
    };

    const provider = mockProvider(mockResponse);
    const rateLimiter = new RateLimiter(makeModelConfig(), {
      nowImpl: () => 0,
      sleepImpl: async () => {},
    });
    const service = createInferenceService(makeModelConfig(), { provider, rateLimiter });

    const response = await service.detect({
      screenshot: SAMPLE_SCREENSHOT,
      imageWidth: 2000,
      imageHeight: 2000,
      language: 'english',
      promptVariant: 'viewport',
      taxonomy: TAXONOMY_ENTRIES,
      scanSessionId: 'test-session',
      modelConfig: makeModelConfig(),
      viewportIndex: 0,
    });

    expect(response.detections).toHaveLength(1);
    const det = response.detections[0];
    // xmin=500/1000*2000=1000, ymin=500/1000*2000=1000
    // xmax=1000/1000*2000=2000, ymax=1000/1000*2000=2000
    // → x=1000, y=1000, width=1000, height=1000
    expect(det.bbox.x).toBe(1000);
    expect(det.bbox.y).toBe(1000);
    expect(det.bbox.width).toBe(1000);
    expect(det.bbox.height).toBe(1000);
  });

  it('detect() sanitizes DOM before sending to the VLM', async () => {
    let capturedContent: unknown = null;
    const capturingProvider: InferenceProvider = {
      name: 'capture',
      async chat(request: ProviderChatRequest): Promise<ProviderChatResponse> {
        // Capture the user message content for inspection.
        const userMsg = request.messages.find((m) => m.role === 'user');
        if (userMsg) {
          capturedContent = userMsg.content;
        }
        return {
          content: '{"patterns": []}',
          usage: {},
          modelName: 'gpt-4o',
          latencyMs: 100,
        };
      },
    };

    const rateLimiter = new RateLimiter(makeModelConfig(), {
      nowImpl: () => 0,
      sleepImpl: async () => {},
    });
    const service = createInferenceService(makeModelConfig(), {
      provider: capturingProvider,
      rateLimiter,
      sanitizeDom: true,
    });

    await service.detect({
      screenshot: SAMPLE_SCREENSHOT,
      dom: '<div onclick="evil()">text<script>alert(1)</script></div>',
      imageWidth: 1920,
      imageHeight: 1080,
      language: 'english',
      promptVariant: 'viewport',
      taxonomy: TAXONOMY_ENTRIES,
      scanSessionId: 'test-session',
      modelConfig: makeModelConfig(),
      viewportIndex: 0,
    });

    // The user content should be an array; the text part should not contain <script> or onclick.
    expect(capturedContent).not.toBeNull();
    const contentStr = JSON.stringify(capturedContent);
    expect(contentStr).not.toContain('<script');
    expect(contentStr).not.toContain('onclick');
    expect(contentStr).toContain('<div>');
    expect(contentStr).toContain('text');
  });

  it('verify() returns confirmed + reason + adjustedConfidence', async () => {
    const mockResponse: ProviderChatResponse = {
      content: JSON.stringify({
        confirmed: true,
        reason: 'Pattern is clearly visible at the claimed location.',
        adjustedConfidence: 0.92,
      }),
      usage: { promptTokens: 80, completionTokens: 30, totalTokens: 110 },
      modelName: 'gpt-4o',
      latencyMs: 800,
    };

    const provider = mockProvider(mockResponse);
    const rateLimiter = new RateLimiter(makeModelConfig(), {
      nowImpl: () => 0,
      sleepImpl: async () => {},
    });
    const service = createInferenceService(makeModelConfig(), { provider, rateLimiter });

    const response = await service.verify({
      screenshot: SAMPLE_SCREENSHOT,
      category: 'Nagging' as never,
      bbox: { x: 100, y: 200, width: 300, height: 400 },
      evidence: 'Popup with no close button',
      imageWidth: 1920,
      imageHeight: 1080,
      language: 'english',
      taxonomy: TAXONOMY_ENTRIES,
      modelConfig: makeModelConfig(),
    });

    expect(response.confirmed).toBe(true);
    expect(response.reason).toContain('clearly visible');
    expect(response.adjustedConfidence as number).toBe(0.92);
    expect(response.usage.promptTokens).toBe(80);
    expect(response.usage.latencyMs).toBe(800);
  });

  it('verify() handles false verdict', async () => {
    const mockResponse: ProviderChatResponse = {
      content: JSON.stringify({
        confirmed: false,
        reason: 'No popup visible at the claimed location.',
        adjustedConfidence: 0.2,
      }),
      usage: {},
      modelName: 'gpt-4o',
      latencyMs: 100,
    };

    const provider = mockProvider(mockResponse);
    const rateLimiter = new RateLimiter(makeModelConfig(), {
      nowImpl: () => 0,
      sleepImpl: async () => {},
    });
    const service = createInferenceService(makeModelConfig(), { provider, rateLimiter });

    const response = await service.verify({
      screenshot: SAMPLE_SCREENSHOT,
      category: 'Nagging' as never,
      bbox: { x: 100, y: 200, width: 300, height: 400 },
      evidence: 'Popup with no close button',
      imageWidth: 1920,
      imageHeight: 1080,
      language: 'english',
      taxonomy: TAXONOMY_ENTRIES,
      modelConfig: makeModelConfig(),
    });

    expect(response.confirmed).toBe(false);
    expect(response.adjustedConfidence as number).toBe(0.2);
  });

  it('detect() handles strict single-object schema (no patterns array)', async () => {
    // Some prompts/models return a single object instead of {patterns: [...]}.
    const mockResponse: ProviderChatResponse = {
      content: JSON.stringify({
        type: 'Nagging',
        confidence: 0.85,
        bbox: [100, 200, 300, 400],
        evidence: 'Popup with no close button',
        location: 'Center modal',
        description: 'Modal blocks page interaction',
      }),
      usage: {},
      modelName: 'gpt-4o',
      latencyMs: 100,
    };

    const provider = mockProvider(mockResponse);
    const rateLimiter = new RateLimiter(makeModelConfig(), {
      nowImpl: () => 0,
      sleepImpl: async () => {},
    });
    const service = createInferenceService(makeModelConfig(), { provider, rateLimiter });

    const response = await service.detect({
      screenshot: SAMPLE_SCREENSHOT,
      imageWidth: 1920,
      imageHeight: 1080,
      language: 'english',
      promptVariant: 'viewport',
      taxonomy: TAXONOMY_ENTRIES,
      scanSessionId: 'test-session',
      modelConfig: makeModelConfig(),
      viewportIndex: 0,
    });

    expect(response.detections).toHaveLength(1);
    expect(response.detections[0].category).toBe('Nagging');
  });

  it('detect() throws on Azure provider without async init', () => {
    expect(() =>
      createInferenceService(makeModelConfig({ provider: 'azure' })),
    ).toThrow(/Azure provider requires async initialization/);
  });

  it('detect() escalates max tokens once when the model truncates mid-thinking', async () => {
    const truncated = {
      content:
        '<think>The user wants me to analyze this page. Checking every category carefully... ' +
        'no countdown, no popups, clean layout. I will report zero patterns.',
      usage: {},
      modelName: 'qwen3.5-4b',
      latencyMs: 500,
    };
    const answered = {
      content: JSON.stringify({ patterns: [], summary: { total_patterns: 0 } }),
      usage: {},
      modelName: 'qwen3.5-4b',
      latencyMs: 500,
    };
    const calls: ProviderChatRequest[] = [];
    const provider: InferenceProvider = {
      name: 'mock',
      async chat(request: ProviderChatRequest): Promise<ProviderChatResponse> {
        calls.push(request);
        return calls.length === 1 ? truncated : answered;
      },
    };
    const rateLimiter = new RateLimiter(makeModelConfig(), {
      nowImpl: () => 0,
      sleepImpl: async () => {},
    });
    const service = createInferenceService(makeModelConfig(), { provider, rateLimiter });

    const response = await service.detect({
      screenshot: SAMPLE_SCREENSHOT,
      imageWidth: 1920,
      imageHeight: 1080,
      language: 'english',
      promptVariant: 'viewport',
      taxonomy: TAXONOMY_ENTRIES,
      scanSessionId: 'test-session',
      modelConfig: makeModelConfig(), // maxTokens 2048
      viewportIndex: 0,
    });

    expect(calls).toHaveLength(2);
    expect(calls[0].modelConfig.maxTokens).toBe(2048);
    expect(calls[1].modelConfig.maxTokens).toBe(4096); // doubled on retry
    expect(calls[0].noThink).toBe(false);
    expect(calls[1].noThink).toBe(true); // retry asks for no thinking
    expect(response.detections).toEqual([]);
  });

  it('detect() on a local server retries with thinking off, not with more tokens', async () => {
    const calls: ProviderChatRequest[] = [];
    const provider: InferenceProvider = {
      name: 'mock',
      async chat(request: ProviderChatRequest): Promise<ProviderChatResponse> {
        calls.push(request);
        return {
          content:
            calls.length === 1
              ? '<think>Long reasoning about the flash sale banner that never ends'
              : JSON.stringify({ patterns: [], summary: { total_patterns: 0 } }),
          usage: {},
          modelName: 'qwen3.5-9b-moq',
          latencyMs: 500,
        };
      },
    };
    const local = makeModelConfig({ provider: 'lmstudio' });
    const rateLimiter = new RateLimiter(local, { nowImpl: () => 0, sleepImpl: async () => {} });
    const service = createInferenceService(local, { provider, rateLimiter });
    await service.detect({
      screenshot: SAMPLE_SCREENSHOT,
      imageWidth: 1920,
      imageHeight: 1080,
      language: 'english',
      promptVariant: 'viewport',
      taxonomy: TAXONOMY_ENTRIES,
      scanSessionId: 'test-session',
      modelConfig: local,
      viewportIndex: 0,
    });
    expect(calls).toHaveLength(2);
    expect(calls[1].noThink).toBe(true);
    expect(calls[1].modelConfig.maxTokens).toBe(calls[0].modelConfig.maxTokens);
  });

  it('detect() escalates at most once, then surfaces the reasoning error', async () => {
    const truncated = {
      content: '</think>Endless reasoning with no braces anywhere, never finishing',
      usage: {},
      modelName: 'qwen3.5-4b',
      latencyMs: 500,
    };
    let calls = 0;
    const provider: InferenceProvider = {
      name: 'mock',
      async chat(): Promise<ProviderChatResponse> {
        calls++;
        return truncated;
      },
    };
    const rateLimiter = new RateLimiter(makeModelConfig(), {
      nowImpl: () => 0,
      sleepImpl: async () => {},
    });
    const service = createInferenceService(makeModelConfig(), { provider, rateLimiter });

    await expect(
      service.detect({
        screenshot: SAMPLE_SCREENSHOT,
        imageWidth: 1920,
        imageHeight: 1080,
        language: 'english',
        promptVariant: 'viewport',
        taxonomy: TAXONOMY_ENTRIES,
        scanSessionId: 'test-session',
        modelConfig: makeModelConfig(),
        viewportIndex: 0,
      }),
    ).rejects.toThrow(/reasoning \(thinking mode\)/);
    expect(calls).toBe(2);
  });
});
