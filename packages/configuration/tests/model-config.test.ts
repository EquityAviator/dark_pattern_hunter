import { describe, it, expect } from 'vitest';
import { resolveModelConfig } from '../src/model-config.js';

describe('model-config (env / CLI)', () => {
  it('resolveModelConfig returns a default config', () => {
    delete process.env.DPH_AI_PROVIDER;
    delete process.env.DPH_DETECTION_MODEL;
    const config = resolveModelConfig('detection');
    expect(config.provider).toBe('openai');
    expect(config.modelName).toBe('gpt-4o');
    // Default raised to 4096: reasoning models spend part of the budget on thinking.
    expect(config.maxTokens).toBe(4096);
    expect(config.temperature).toBe(0.1);
    // Registry data fills protocol and base URL.
    expect(config.protocol).toBe('openai');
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

  it('env local provider gets /v1 and the local flag', () => {
    process.env.DPH_AI_PROVIDER = 'lmstudio';
    process.env.DPH_AI_BASE_URL = 'http://localhost:1234';
    const config = resolveModelConfig('detection');
    expect(config.baseUrl).toBe('http://localhost:1234/v1');
    expect(config.isLocal).toBe(true);
    delete process.env.DPH_AI_PROVIDER;
    delete process.env.DPH_AI_BASE_URL;
  });

  it('temperature is 0.0 for vlm-ui-tars mode', () => {
    process.env.DPH_VL_MODE = 'vlm-ui-tars';
    const config = resolveModelConfig('detection');
    expect(config.temperature).toBe(0.0);
    delete process.env.DPH_VL_MODE;
  });
});
