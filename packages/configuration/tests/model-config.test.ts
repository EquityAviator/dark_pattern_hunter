import { describe, it, expect } from 'vitest';
import { resolveModelConfig, PROVIDER_DEFAULTS } from '../src/model-config.js';
import { aiConfigToModelConfig } from '../src/ai-config.js';

describe('model-config', () => {
  it('resolveModelConfig returns a default config', () => {
    delete process.env.DPH_AI_PROVIDER;
    delete process.env.DPH_DETECTION_MODEL;
    const config = resolveModelConfig('detection');
    expect(config.provider).toBe('openai');
    expect(config.modelName).toBe('gpt-4o');
    // Default raised to 4096: reasoning models spend part of the budget on thinking.
    expect(config.maxTokens).toBe(4096);
    expect(config.temperature).toBe(0.1);
  });

  it('aiConfigToModelConfig appends /v1 to bare local hosts (LM Studio)', () => {
    const config = aiConfigToModelConfig({
      provider: 'lmstudio',
      modelName: 'qwen3.5-4b',
      localHost: 'http://localhost:1234',
    });
    expect(config.baseUrl).toBe('http://localhost:1234/v1');
    // Local servers get extra headroom for reasoning models' thinking.
    expect(config.maxTokens).toBe(8192);
  });

  it('aiConfigToModelConfig keeps an explicit /v1 suffix without doubling', () => {
    const config = aiConfigToModelConfig({
      provider: 'lmstudio',
      modelName: 'qwen3.5-4b',
      localHost: 'http://localhost:1234/v1/',
    });
    expect(config.baseUrl).toBe('http://localhost:1234/v1');
  });

  it('aiConfigToModelConfig does not touch remote providers', () => {
    const config = aiConfigToModelConfig({
      provider: 'openai',
      modelName: 'gpt-4o',
      apiKey: 'sk-test',
    });
    expect(config.baseUrl).toBe('https://api.openai.com/v1');
  });

  it('resolveModelConfig reads env vars', () => {
    process.env.DPH_AI_PROVIDER = 'openrouter';
    process.env.DPH_DETECTION_MODEL = 'qwen-vl-plus';
    process.env.DPH_VL_MODE = 'qwen-vl';
    const config = resolveModelConfig('detection');
    expect(config.provider).toBe('openrouter');
    expect(config.modelName).toBe('qwen-vl-plus');
    expect(config.vlMode).toBe('qwen-vl');
    delete process.env.DPH_AI_PROVIDER;
    delete process.env.DPH_DETECTION_MODEL;
    delete process.env.DPH_VL_MODE;
  });

  it('temperature is 0.0 for vlm-ui-tars mode', () => {
    process.env.DPH_VL_MODE = 'vlm-ui-tars';
    const config = resolveModelConfig('detection');
    expect(config.temperature).toBe(0.0);
    delete process.env.DPH_VL_MODE;
  });

  it('PROVIDER_DEFAULTS has all 9 providers', () => {
    const providers = Object.keys(PROVIDER_DEFAULTS);
    expect(providers).toHaveLength(9);
    expect(providers).toContain('openai');
    expect(providers).toContain('openrouter');
    expect(providers).toContain('anthropic');
    expect(providers).toContain('azure');
    expect(providers).toContain('gemini');
    expect(providers).toContain('qwen');
    expect(providers).toContain('lmstudio');
    expect(providers).toContain('ui-tars');
    expect(providers).toContain('vllm');
  });

  it('openrouter has HTTP-Referer and X-Title headers', () => {
    expect(PROVIDER_DEFAULTS.openrouter.headers?.['HTTP-Referer']).toContain('dark-pattern-hunter');
    expect(PROVIDER_DEFAULTS.openrouter.headers?.['X-Title']).toBe('Dark Pattern Hunter');
  });

  it('local providers have low rate limit delay', () => {
    expect(PROVIDER_DEFAULTS.lmstudio.rateLimitDelayMs).toBeLessThan(500);
    expect(PROVIDER_DEFAULTS['ui-tars'].rateLimitDelayMs).toBeLessThan(500);
    expect(PROVIDER_DEFAULTS.vllm.rateLimitDelayMs).toBeLessThan(500);
  });
});
