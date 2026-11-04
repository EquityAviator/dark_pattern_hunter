import { describe, expect, it, vi } from 'vitest';
import { getProviderSpec, type ProviderSpec } from '@darkpatternhunter/configuration';

import {
  DiscoveryError,
  capabilityHint,
  detectLocalServers,
  fetchContextTokens,
  listModels,
  probeProvider,
} from '../src/discovery/index.js';

type Route = (url: string, init: RequestInit) => Response | Promise<Response>;

/** Fake fetch: first matching route wins; unmatched → network error. */
function fakeFetch(routes: Record<string, Route | object>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    for (const [pattern, route] of Object.entries(routes)) {
      if (url.includes(pattern)) {
        return typeof route === 'function' ? (route as Route)(url, init) : new Response(JSON.stringify(route));
      }
    }
    throw new TypeError('Failed to fetch');
  }) as unknown as typeof fetch;
  return { fetch: fn, calls };
}

const spec = (id: string): ProviderSpec => getProviderSpec(id)!;
const target = (id: string, apiKey?: string, baseUrl?: string) => ({ spec: spec(id), baseUrl: baseUrl ?? spec(id).baseUrl, apiKey });

describe('generic OpenAI-style lists', () => {
  it('reads vendor capability fields (Mistral) and drops non-chat models', async () => {
    const { fetch, calls } = fakeFetch({
      '/models': {
        data: [
          { id: 'pixtral-large-latest', capabilities: { vision: true, function_calling: true }, max_context_length: 131072 },
          { id: 'mistral-small-latest', capabilities: { vision: false, function_calling: true } },
          { id: 'mistral-embed' },
        ],
      },
    });
    const models = await listModels(target('mistral', 'k'), { fetch });
    expect(models.map((m) => m.id)).toEqual(['mistral-small-latest', 'pixtral-large-latest']);
    expect(models[1]).toMatchObject({ vision: true, tools: true, contextTokens: 131072, source: 'api' });
    expect(models[0].vision).toBe(false);
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer k');
  });

  it('fills unknown capabilities from hints (OpenAI ids only)', async () => {
    const { fetch } = fakeFetch({ '/models': { data: [{ id: 'gpt-4o-mini' }, { id: 'whisper-1' }, { id: 'some-new-model' }] } });
    const models = await listModels(target('openai', 'k'), { fetch });
    expect(models.find((m) => m.id === 'gpt-4o-mini')).toMatchObject({ vision: true, tools: true, source: 'hint' });
    expect(models.find((m) => m.id === 'some-new-model')).toMatchObject({ source: 'none' });
    expect(models.find((m) => m.id === 'whisper-1')).toBeUndefined();
  });

  it('OpenRouter: modalities, tool support, context and free tier', async () => {
    const { fetch, calls } = fakeFetch({
      '/models': {
        data: [
          {
            id: 'qwen/qwen3-vl-30b:free',
            name: 'Qwen3 VL 30B (free)',
            context_length: 32768,
            architecture: { input_modalities: ['text', 'image'] },
            supported_parameters: ['tools', 'reasoning'],
            pricing: { prompt: '0', completion: '0' },
          },
          { id: 'deepseek/deepseek-chat', architecture: { input_modalities: ['text'] }, supported_parameters: ['temperature'], pricing: { prompt: '0.0000003', completion: '0.000001' } },
        ],
      },
    });
    const models = await listModels(target('openrouter', 'sk-or'), { fetch });
    const qwen = models.find((m) => m.id.startsWith('qwen'))!;
    expect(qwen).toMatchObject({ vision: true, tools: true, reasoning: true, free: true, contextTokens: 32768, label: 'Qwen3 VL 30B (free)' });
    expect(models.find((m) => m.id.startsWith('deepseek'))).toMatchObject({ vision: false, tools: false });
    expect((calls[0].init.headers as Record<string, string>)['X-Title']).toBe('Dark Pattern Hunter');
  });
});

describe('Anthropic', () => {
  it('uses Anthropic headers and follows pages', async () => {
    const { fetch, calls } = fakeFetch({
      'after_id=b': { data: [{ id: 'claude-c', display_name: 'Claude C' }], has_more: false },
      'models?limit': { data: [{ id: 'claude-a' }, { id: 'claude-b' }], has_more: true, last_id: 'b' },
    });
    const models = await listModels(target('anthropic', 'sk-ant'), { fetch });
    expect(models.map((m) => m.id)).toEqual(['claude-a', 'claude-b', 'claude-c']);
    expect(models[0]).toMatchObject({ vision: true, tools: true });
    const h = calls[0].init.headers as Record<string, string>;
    expect(h['x-api-key']).toBe('sk-ant');
    expect(h['anthropic-version']).toBeTruthy();
    expect(h['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(h.Authorization).toBeUndefined();
  });
});

describe('local servers', () => {
  it('LM Studio: falls back from the v1 REST API to v0 and reads vlm / loaded context', async () => {
    const { fetch } = fakeFetch({
      '/api/v1/models': () => new Response('not found', { status: 404 }),
      '/api/v0/models': {
        data: [
          { id: 'qwen3.5-9b-moq', type: 'vlm', state: 'loaded', loaded_context_length: 8192, max_context_length: 262144, capabilities: ['tool_use'] },
          { id: 'gemma-text', type: 'llm', state: 'not-loaded', max_context_length: 8192 },
          { id: 'nomic-embed', type: 'embeddings' },
        ],
      },
    });
    const models = await listModels(target('lmstudio'), { fetch });
    expect(models.map((m) => m.id)).toEqual(['qwen3.5-9b-moq', 'gemma-text']); // loaded first, embeddings dropped
    expect(models[0]).toMatchObject({ vision: true, tools: true, loaded: true, contextTokens: 8192 });
    expect(models[1]).toMatchObject({ vision: false, loaded: false });
  });

  it('LM Studio: reads the new v1 REST shape', async () => {
    const { fetch } = fakeFetch({
      '/api/v1/models': {
        models: [{ key: 'qwen3.5-9b', display_name: 'Qwen3.5 9B', type: 'llm', capabilities: { vision: true, trained_for_tool_use: true }, loaded_instances: [{ id: 'x', config: { context_length: 6144 } }] }],
      },
    });
    const [m] = await listModels(target('lmstudio'), { fetch });
    expect(m).toMatchObject({ id: 'qwen3.5-9b', vision: true, tools: true, loaded: true, contextTokens: 6144 });
  });

  it('Ollama: tags + show capabilities + running context; idle models use the 4K default', async () => {
    const { fetch } = fakeFetch({
      '/api/tags': { models: [{ name: 'qwen3.5:9b' }, { name: 'llama3.2:3b' }] },
      '/api/ps': { models: [{ name: 'qwen3.5:9b', context_length: 8192 }] },
      '/api/show': async (_u, init) => {
        const { model } = JSON.parse(String(init.body));
        return new Response(JSON.stringify({ capabilities: model === 'qwen3.5:9b' ? ['completion', 'vision', 'tools', 'thinking'] : ['completion', 'tools'] }));
      },
    });
    const models = await listModels(target('ollama'), { fetch });
    expect(models[0]).toMatchObject({ id: 'qwen3.5:9b', vision: true, tools: true, reasoning: true, loaded: true, contextTokens: 8192 });
    expect(models[1]).toMatchObject({ id: 'llama3.2:3b', vision: false, contextTokens: 4096, loaded: false });
  });

  it('Ollama refusing the extension is reported with the OLLAMA_ORIGINS fix', async () => {
    const { fetch } = fakeFetch({ '/api/tags': () => new Response('', { status: 403 }) });
    const err = await listModels(target('ollama'), { fetch }).catch((e) => e);
    expect(err).toBeInstanceOf(DiscoveryError);
    expect(err.kind).toBe('blocked-origin');
    expect(err.help).toMatch(/OLLAMA_ORIGINS/);
  });

  it('llama.cpp: runtime n_ctx and vision from /props', async () => {
    const { fetch } = fakeFetch({
      '/v1/models': { data: [{ id: 'model.gguf', meta: { n_ctx_train: 131072 } }] },
      '/props': { default_generation_settings: { n_ctx: 8192 }, modalities: { vision: true } },
    });
    const [m] = await listModels(target('llamacpp'), { fetch });
    expect(m).toMatchObject({ contextTokens: 8192, vision: true, loaded: true });
  });

  it('a server that is not running says so, with start-up help', async () => {
    const { fetch } = fakeFetch({});
    const err = await listModels(target('vllm'), { fetch }).catch((e) => e);
    expect(err.kind).toBe('not-running');
    expect(err.message).toMatch(/vLLM running/);
    expect(err.help).toMatch(/vllm serve/);
  });

  it('detects running servers on their default ports', async () => {
    const { fetch } = fakeFetch({
      'localhost:1234/api/v1/models': { models: [{ key: 'm', type: 'llm' }] },
      'localhost:11434/api/tags': () => new Response('', { status: 403 }),
    });
    const found = await detectLocalServers({ fetch });
    expect(found.map((f) => [f.spec.id, !!f.blocked])).toEqual([
      ['lmstudio', false],
      ['ollama', true],
    ]);
  });

  it('fetchContextTokens asks the local server for the loaded context', async () => {
    const { fetch } = fakeFetch({ '/api/v1/models': { models: [{ key: 'qwen', type: 'llm', loaded_instances: [{ config: { context_length: 6144 } }] }] } });
    const ctx = await fetchContextTokens(
      { provider: 'lmstudio', isLocal: true, baseUrl: 'http://localhost:1234/v1', modelName: 'qwen', maxTokens: 1, temperature: 0, supportsImages: true },
      { fetch },
    );
    expect(ctx).toBe(6144);
  });
});

describe('errors and probing', () => {
  it('rejected key, missing key, missing list', async () => {
    const { fetch } = fakeFetch({ '/models': () => new Response('{"error":"bad key"}', { status: 401 }) });
    expect((await listModels(target('deepseek', 'bad'), { fetch }).catch((e) => e)).kind).toBe('invalid-key');
    expect((await listModels(target('deepseek'), { fetch }).catch((e) => e)).kind).toBe('missing-input');
    expect((await listModels(target('perplexity', 'k'), { fetch }).catch((e) => e)).kind).toBe('no-model-list');
  });

  it('probe reports ok with model count, and treats "no model list" as reachable', async () => {
    const { fetch } = fakeFetch({ '/models': { data: [{ id: 'deepseek-chat' }] } });
    expect(await probeProvider(target('deepseek', 'k'), { fetch })).toMatchObject({ ok: true, modelCount: 1 });
    expect(await probeProvider(target('perplexity', 'k'), { fetch })).toMatchObject({ ok: true, error: { kind: 'no-model-list' } });
  });

  it('hints never invent capabilities for unknown ids', () => {
    expect(capabilityHint('totally-unknown-7b')).toEqual({});
    expect(capabilityHint('claude-sonnet-4-5')).toMatchObject({ vision: true, tools: true });
    expect(capabilityHint('deepseek-reasoner')).toMatchObject({ vision: false, tools: true, reasoning: true });
  });
});
