import { describe, expect, it } from 'vitest';
import { TAXONOMY_ENTRIES } from '@darkpatternhunter/domain';
import type { DPHModelConfig } from '@darkpatternhunter/configuration';

import { createInferenceService } from '../src/inference-service.js';
import type { InferenceProvider, ProviderChatRequest, ProviderChatResponse } from '../src/providers/provider.js';
import { RateLimiter } from '../src/rate-limiter.js';
import { CATEGORY_BATCHES, detectKeepingThinking } from '../src/thinking-cascade.js';
import { ThinkingTruncatedError } from '../src/parsing/response-parser.js';

const model: DPHModelConfig = {
  provider: 'lmstudio',
  modelName: 'qwen3.5-9b-moq',
  baseUrl: 'http://localhost:1234/v1',
  maxTokens: 8192,
  temperature: 0.1,
  supportsImages: true,
};

const request = {
  screenshot: 'data:image/png;base64,iVBORw0KGgoAAAANS=',
  imageWidth: 1024,
  imageHeight: 576,
  language: 'english' as const,
  promptVariant: 'viewport' as const,
  bboxSpace: 'pixelXYWH' as const,
  taxonomy: TAXONOMY_ENTRIES,
  scanSessionId: 's',
  modelConfig: model,
  viewportIndex: 0,
};

/** Categories listed in the system prompt of a call. */
function askedCategories(req: ProviderChatRequest): string[] {
  const system = String(req.messages.find((m) => m.role === 'system')?.content ?? '');
  return TAXONOMY_ENTRIES.map((e) => e.label).filter((l) => system.includes(`\n${l}\n`) || system.endsWith(`\n${l}`));
}

const reasoningOnly = (): never => {
  throw new ThinkingTruncatedError('all reasoning');
};

function answer(category: string): ProviderChatResponse {
  return {
    content: JSON.stringify({
      patterns: [{ category, bbox: [10, 10, 200, 40], confidence: 0.9, evidence: 'e', description: 'd', severity: 'high' }],
    }),
    usage: {},
    modelName: model.modelName,
    latencyMs: 1,
  };
}

function service(chat: (req: ProviderChatRequest) => ProviderChatResponse) {
  const calls: ProviderChatRequest[] = [];
  const provider: InferenceProvider = {
    name: 'mock',
    async chat(req) {
      calls.push(req);
      return chat(req);
    },
  };
  const rateLimiter = new RateLimiter(model, { nowImpl: () => 0, sleepImpl: async () => {} });
  return { calls, svc: createInferenceService(model, { provider, rateLimiter }) };
}

describe('detectKeepingThinking', () => {
  it('answers in one call when the full taxonomy fits', async () => {
    const { calls, svc } = service(() => answer('Nagging'));
    const r = await detectKeepingThinking(svc, request);
    expect(r.mode).toBe('full');
    expect(calls).toHaveLength(1);
    expect(calls[0].noThink).toBe(false);
  });

  it('splits into category batches with thinking still on', async () => {
    // The model runs out of room on 19 categories but manages a batch (up to 7).
    const { calls, svc } = service((req) => {
      const asked = askedCategories(req);
      return asked.length > 7 ? reasoningOnly() : answer(asked[0]!);
    });
    const r = await detectKeepingThinking(svc, request);
    expect(r.mode).toBe('batched');
    expect(r.noThinkBatches).toBe(0);
    expect(calls).toHaveLength(1 + CATEGORY_BATCHES.length);
    expect(calls.every((c) => !c.noThink)).toBe(true);
    // every category asked exactly once across the batches
    const asked = calls.slice(1).flatMap(askedCategories);
    expect(asked.sort()).toEqual(TAXONOMY_ENTRIES.map((e) => e.label).sort());
    expect(r.detections.map((d) => d.category)).toEqual(CATEGORY_BATCHES.map((b) => b[0]));
  });

  it('turns thinking off only for a batch that still runs out', async () => {
    const { calls, svc } = service((req) => {
      const asked = askedCategories(req);
      if (asked.length > 7) return reasoningOnly();
      if (asked.includes('Sneaking') && !req.noThink) return reasoningOnly();
      return answer(asked[0]!);
    });
    const r = await detectKeepingThinking(svc, request);
    expect(r.noThinkBatches).toBe(1);
    expect(calls.filter((c) => c.noThink)).toHaveLength(1);
    expect(r.detections).toHaveLength(3);
  });

  it('passes other errors through', async () => {
    const { svc } = service(() => {
      throw new Error('HTTP 400: model not loaded');
    });
    await expect(detectKeepingThinking(svc, request)).rejects.toThrow(/model not loaded/);
  });
});
