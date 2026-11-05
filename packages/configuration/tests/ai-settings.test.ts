import { describe, expect, it } from 'vitest';

import {
  EMPTY_AI_SETTINGS,
  assessAISettings,
  migrateLegacyItems,
  resolveActiveModel,
  withActiveModel,
  withCustomProvider,
  withModelOverride,
  withProvider,
  withoutCustomProvider,
  withRoleModel,
} from '../src/ai-settings.js';
import {
  PROVIDERS,
  getProviderSpec,
  normalizeBaseUrl,
  serverRoot,
  validateBaseUrl,
  validateProviderId,
} from '../src/providers.js';

describe('provider registry', () => {
  it('ids are unique and every entry is usable', () => {
    const ids = PROVIDERS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PROVIDERS) {
      expect(validateBaseUrl(p.baseUrl)).toBeNull();
      expect(p.rateLimitDelayMs).toBeGreaterThan(0);
      if (p.kind === 'local') expect(p.setupHelp).toBeTruthy();
    }
  });

  it('covers global, Chinese, aggregator and local providers', () => {
    const has = (id: string) => !!getProviderSpec(id);
    for (const id of ['openai', 'anthropic', 'gemini', 'xai', 'mistral']) expect(has(id)).toBe(true);
    for (const id of ['deepseek', 'qwen', 'moonshot', 'zhipu', 'minimax', 'doubao', 'qianfan', 'hunyuan', 'stepfun', 'yi', 'siliconflow']) {
      expect(has(id)).toBe(true);
    }
    for (const id of ['openrouter', 'groq', 'together', 'huggingface']) expect(has(id)).toBe(true);
    for (const id of ['lmstudio', 'ollama', 'llamacpp', 'vllm', 'unsloth', 'jan', 'koboldcpp']) {
      expect(getProviderSpec(id)?.kind).toBe('local');
    }
    expect(getProviderSpec('anthropic')?.protocol).toBe('anthropic');
  });

  it('one base-URL rule: bare local hosts get /v1, nothing is doubled', () => {
    const lm = getProviderSpec('lmstudio')!;
    expect(normalizeBaseUrl(lm, 'http://localhost:1234')).toBe('http://localhost:1234/v1');
    expect(normalizeBaseUrl(lm, 'http://localhost:1234/v1/')).toBe('http://localhost:1234/v1');
    expect(normalizeBaseUrl(getProviderSpec('zhipu')!, 'https://open.bigmodel.cn/api/paas/v4/')).toBe(
      'https://open.bigmodel.cn/api/paas/v4',
    );
    expect(serverRoot('http://localhost:11434/v1')).toBe('http://localhost:11434');
  });

  it('validates custom provider ids', () => {
    expect(validateProviderId('acme-gateway')).toBeNull();
    expect(validateProviderId('Acme')).toMatch(/lowercase/);
    expect(validateProviderId('openai')).toMatch(/built-in/);
  });
});

describe('settings v2', () => {
  it('keys are kept per provider; switching does not lose them', () => {
    let s = withProvider(EMPTY_AI_SETTINGS, 'openai', { apiKey: 'sk-openai' });
    s = withProvider(s, 'deepseek', { apiKey: 'sk-ds' });
    s = withActiveModel(s, 'deepseek', 'deepseek-chat');
    s = withActiveModel(s, 'openai', 'gpt-4o-mini');
    expect(s.providers.deepseek.apiKey).toBe('sk-ds');
    expect(s.providers.deepseek.lastModel).toBe('deepseek-chat');
    expect(s.active).toEqual({ providerId: 'openai', modelId: 'gpt-4o-mini' });
    expect(s.mode).toBe('cloud');
  });

  it('resolves a cloud model with registry data and capabilities', () => {
    let s = withProvider(EMPTY_AI_SETTINGS, 'openrouter', {
      apiKey: 'sk-or',
      models: [{ id: 'qwen/qwen3-vl:free', vision: true, tools: true, contextTokens: 32768, free: true, source: 'api' }],
    });
    s = withActiveModel(s, 'openrouter', 'qwen/qwen3-vl:free');
    const m = resolveActiveModel(s)!;
    expect(m).toMatchObject({
      provider: 'openrouter',
      protocol: 'openai',
      isLocal: false,
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: 'sk-or',
      supportsImages: true,
      supportsTools: true,
      contextTokens: 32768,
    });
    expect((m.extraConfig as any).headers['X-Title']).toBe('Dark Pattern Hunter');
    expect((m.extraConfig as any).rateLimitDelayMs).toBe(3000); // free model
  });

  it('resolves a local model: edited host, no key, longer budget', () => {
    let s = withProvider(EMPTY_AI_SETTINGS, 'ollama', { baseUrl: 'http://127.0.0.1:11434' });
    s = withActiveModel(s, 'ollama', 'qwen3.5:9b');
    const m = resolveActiveModel(s)!;
    expect(m.baseUrl).toBe('http://127.0.0.1:11434/v1');
    expect(m.apiKey).toBe('not-needed');
    expect(m.isLocal).toBe(true);
    expect(m.maxTokens).toBe(8192);
    expect(s.mode).toBe('local');
  });

  it('overrides win over discovered capabilities', () => {
    let s = withProvider(EMPTY_AI_SETTINGS, 'lmstudio', { models: [{ id: 'm', vision: true, source: 'api' }] });
    s = withActiveModel(s, 'lmstudio', 'm');
    s = withModelOverride(s, 'lmstudio', 'm', { vision: false, contextTokens: 6144 });
    const m = resolveActiveModel(s)!;
    expect(m.supportsImages).toBe(false);
    expect(m.contextTokens).toBe(6144);
  });

  it('custom providers resolve like built-ins and can be removed', () => {
    let s = withCustomProvider(EMPTY_AI_SETTINGS, {
      id: 'acme',
      name: 'Acme Gateway',
      kind: 'cloud',
      protocol: 'anthropic',
      baseUrl: 'https://gw.acme.test/v1',
      keyRequired: true,
    });
    s = withProvider(s, 'acme', { apiKey: 'k' });
    s = withActiveModel(s, 'acme', 'claude-x');
    expect(resolveActiveModel(s)).toMatchObject({ provider: 'acme', protocol: 'anthropic', baseUrl: 'https://gw.acme.test/v1' });
    s = withoutCustomProvider(s, 'acme');
    expect(s.active).toBeUndefined();
    expect(s.providers.acme).toBeUndefined();
  });

  it('assessment explains what is missing', () => {
    expect(assessAISettings(EMPTY_AI_SETTINGS).reason).toMatch(/No AI model selected/);
    const noKey = withActiveModel(EMPTY_AI_SETTINGS, 'anthropic', 'claude-sonnet');
    expect(assessAISettings(noKey).reason).toMatch(/Anthropic.*API key missing/);
    const textOnly = withModelOverride(
      withActiveModel(withProvider(EMPTY_AI_SETTINGS, 'deepseek', { apiKey: 'k' }), 'deepseek', 'deepseek-chat'),
      'deepseek',
      'deepseek-chat',
      { vision: false },
    );
    const a = assessAISettings(textOnly);
    expect(a.configured).toBe(true);
    expect(a.canSeeImages).toBe(false);
    expect(a.canUseTools).toBe(true); // unknown → allowed
  });

  it('a navigator role can use a different model', () => {
    let s = withProvider(EMPTY_AI_SETTINGS, 'openai', { apiKey: 'k' });
    s = withActiveModel(s, 'openai', 'gpt-4o');
    s = { ...s, roles: { navigator: { providerId: 'lmstudio', modelId: 'qwen3.5-9b' } } };
    expect(resolveActiveModel(s, 'navigator')?.provider).toBe('lmstudio');
    expect(resolveActiveModel(s, 'detection')?.provider).toBe('openai');
  });
});

describe('migration from earlier storage layouts', () => {
  it('v1 dph-ai-* LM Studio config', () => {
    const s = migrateLegacyItems({
      'dph-ai-provider': 'lmstudio',
      'dph-ai-model-name': 'qwen3.5-9b-moq',
      'dph-ai-local-host': 'http://localhost:1234',
      'dph-ai-disable-images': true,
    })!;
    expect(s.active).toEqual({ providerId: 'lmstudio', modelId: 'qwen3.5-9b-moq' });
    expect(s.providers.lmstudio.baseUrl).toBe('http://localhost:1234/v1');
    expect(s.providers.lmstudio.overrides?.['qwen3.5-9b-moq']?.vision).toBe(false);
    expect(s.mode).toBe('local');
  });

  it('v1 OpenRouter config uses the OpenRouter model key', () => {
    const s = migrateLegacyItems({
      'dph-ai-provider': 'openrouter',
      'dph-ai-api-key': 'sk-or',
      'dph-ai-model-name': 'gpt-4o',
      'dph-ai-openrouter-model': 'google/gemma-3-27b-it:free',
    })!;
    expect(s.active).toEqual({ providerId: 'openrouter', modelId: 'google/gemma-3-27b-it:free' });
    expect(s.providers.openrouter.apiKey).toBe('sk-or');
  });

  it('first UI keys keep both cloud keys', () => {
    const s = migrateLegacyItems({ aiProvider: 'openrouter', openaiApiKey: 'sk-a', openrouterApiKey: 'sk-b', openrouterModel: 'x:free' })!;
    expect(s.providers.openai.apiKey).toBe('sk-a');
    expect(s.providers.openrouter.apiKey).toBe('sk-b');
    expect(s.active?.providerId).toBe('openrouter');
  });

  it('ui-tars maps to the vLLM slot; nothing to migrate gives null', () => {
    const s = migrateLegacyItems({ 'dph-ai-provider': 'ui-tars', 'dph-ai-model-name': 'ui-tars-1.5-7b' })!;
    expect(s.active?.providerId).toBe('vllm');
    expect(migrateLegacyItems({})).toBeNull();
  });
});

describe('role models (Journey navigator)', () => {
  it('a navigator model is used for that role only, and can be cleared', () => {
    let s = withActiveModel(EMPTY_AI_SETTINGS, 'lmstudio', 'qwen2.5-vl-7b');
    s = withProvider(s, 'lmstudio', { models: [{ id: 'qwen2.5-vl-7b', vision: true, tools: false, source: 'api' }] });
    expect(assessAISettings(s, 'navigator').canUseTools).toBe(false);

    s = withRoleModel(s, 'navigator', { providerId: 'openai', modelId: 'gpt-4o-mini' });
    s = withProvider(s, 'openai', { apiKey: 'sk-test' });
    expect(resolveActiveModel(s, 'navigator')?.modelName).toBe('gpt-4o-mini');
    expect(resolveActiveModel(s, 'detection')?.modelName).toBe('qwen2.5-vl-7b');
    expect(assessAISettings(s, 'navigator').canUseTools).toBe(true);
    expect(s.providers.openai?.lastModel).toBe('gpt-4o-mini');

    s = withRoleModel(s, 'navigator', undefined);
    expect(s.roles).toBeUndefined();
    expect(resolveActiveModel(s, 'navigator')?.modelName).toBe('qwen2.5-vl-7b');
  });
});
