/**
 * @darkpatternhunter/inference — model discovery.
 *
 * Lists a provider's models with their capabilities (vision, tools, context
 * length, loaded state, free tier), probes servers and finds running local
 * servers. One generic OpenAI-style adapter plus small adapters for
 * providers whose list is richer or lives elsewhere (Anthropic, OpenRouter,
 * LM Studio, Ollama, llama.cpp, KoboldCpp). The provider registry says which
 * adapter a provider uses (`ProviderSpec.discovery`).
 *
 * Every failure is a `DiscoveryError` with a kind the UI turns into a fix:
 * wrong key, server not running, extension origin refused (Ollama), no model
 * list, timeout.
 */

import {
  type DPHModelConfig,
  type ModelInfo,
  PROVIDERS,
  type ProviderSpec,
  getProviderSpec,
  joinUrl,
  serverRoot,
} from '@darkpatternhunter/configuration';

import { NON_CHAT_MODEL, capabilityHint } from './hints.js';

export { capabilityHint } from './hints.js';

export type DiscoveryErrorKind =
  | 'missing-input'
  | 'invalid-key'
  | 'blocked-origin'
  | 'not-running'
  | 'timeout'
  | 'no-model-list'
  | 'bad-response'
  | 'http';

export class DiscoveryError extends Error {
  override readonly name = 'DiscoveryError';
  constructor(
    readonly kind: DiscoveryErrorKind,
    message: string,
    /** What the user can do about it. */
    readonly help?: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export interface DiscoveryTarget {
  readonly spec: ProviderSpec;
  /** Effective base URL (already normalised). */
  readonly baseUrl: string;
  readonly apiKey?: string;
}

export interface DiscoveryOptions {
  readonly fetch?: typeof fetch;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 8000;
const ANTHROPIC_VERSION = '2023-06-01';
/** Ollama's context when nothing else is configured (OLLAMA_CONTEXT_LENGTH unset). */
const OLLAMA_DEFAULT_CONTEXT = 4096;
const OLLAMA_SHOW_LIMIT = 30;

// ── HTTP ─────────────────────────────────────────────────────────────────────

function authHeaders(t: DiscoveryTarget): Record<string, string> {
  const key = t.apiKey && t.apiKey !== 'not-needed' ? t.apiKey : undefined;
  const headers: Record<string, string> = { Accept: 'application/json', ...(t.spec.headers ?? {}) };
  if (t.spec.protocol === 'anthropic') {
    headers['anthropic-version'] = ANTHROPIC_VERSION;
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    if (key) headers['x-api-key'] = key;
  } else if (key) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

async function requestJson(
  t: DiscoveryTarget,
  url: string,
  opts: DiscoveryOptions,
  init: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<any> {
  const fetchImpl = opts.fetch ?? fetch;
  const timeout = AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
  const isLocal = t.spec.kind === 'local';
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: init.method ?? 'GET',
      headers: { ...authHeaders(t), ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal,
    });
  } catch (error) {
    if (opts.signal?.aborted) throw error;
    if (timeout.aborted) {
      throw new DiscoveryError('timeout', `${url} did not answer within ${(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS) / 1000}s.`);
    }
    throw isLocal
      ? new DiscoveryError(
          'not-running',
          `Nothing answered at ${serverRoot(t.baseUrl)} — is ${t.spec.name} running?`,
          t.spec.setupHelp,
        )
      : new DiscoveryError('http', `Cannot reach ${url}. Check the base URL and your connection.`);
  }
  if (!res.ok) {
    const status = res.status;
    if (status === 401 || (status === 403 && !isLocal)) {
      throw new DiscoveryError('invalid-key', `${t.spec.name} rejected the API key (HTTP ${status}).`, 'Check the key and that it has API access.', status);
    }
    if (status === 403 && isLocal) {
      throw new DiscoveryError(
        'blocked-origin',
        `${t.spec.name} refused the extension (HTTP 403).`,
        t.spec.setupHelp,
        status,
      );
    }
    if (status === 404 || status === 405) {
      throw new DiscoveryError('no-model-list', `${url} does not offer a model list.`, 'Type the model id by hand.', status);
    }
    const text = await res.text().catch(() => '');
    throw new DiscoveryError('http', `HTTP ${status} from ${url}${text ? `: ${text.slice(0, 160)}` : ''}`, undefined, status);
  }
  try {
    return await res.json();
  } catch {
    throw new DiscoveryError('bad-response', `${url} did not return JSON.`);
  }
}

// ── Parsing helpers ──────────────────────────────────────────────────────────

const num = (...values: unknown[]): number | undefined => {
  for (const v of values) {
    const n = typeof v === 'string' ? Number(v) : v;
    if (typeof n === 'number' && Number.isFinite(n) && n > 0) return n;
  }
  return undefined;
};

const includesAny = (list: unknown, values: string[]): boolean | undefined =>
  Array.isArray(list) ? values.some((v) => list.includes(v)) : undefined;

/** Fill unknown capabilities from hints and drop non-chat models. */
function finish(models: ModelInfo[]): ModelInfo[] {
  const seen = new Set<string>();
  const out: ModelInfo[] = [];
  for (const m of models) {
    if (!m.id || seen.has(m.id) || NON_CHAT_MODEL.test(m.id)) continue;
    seen.add(m.id);
    const hint = capabilityHint(m.id);
    const filled = {
      ...m,
      vision: m.vision ?? hint.vision,
      tools: m.tools ?? hint.tools,
      reasoning: m.reasoning ?? hint.reasoning,
    };
    const fromApi = m.vision !== undefined || m.tools !== undefined || m.contextTokens !== undefined;
    const fromHint = hint.vision !== undefined || hint.tools !== undefined;
    out.push({ ...filled, source: fromApi ? 'api' : fromHint ? 'hint' : 'none' });
  }
  return out.sort((a, b) => Number(b.loaded ?? 0) - Number(a.loaded ?? 0) || a.id.localeCompare(b.id));
}

/** One entry of an OpenAI-style list, reading every field vendors are known to add. */
function parseGenericEntry(e: any): ModelInfo | null {
  const id = typeof e === 'string' ? e : (e?.id ?? e?.name ?? e?.model);
  if (typeof id !== 'string' || !id) return null;
  if (typeof e !== 'object') return { id, source: 'none' };
  const caps = e.capabilities;
  const inputs = e.architecture?.input_modalities ?? e.input_modalities ?? e.modalities?.input;
  const priced = e.pricing && Number(e.pricing.prompt) === 0 && Number(e.pricing.completion) === 0;
  return {
    id,
    label: typeof e.name === 'string' && e.name !== id ? e.name : (e.display_name ?? undefined),
    contextTokens: num(
      e.context_length,
      e.context_window,
      e.max_model_len,
      e.max_context_length,
      e.max_input_tokens,
      e.top_provider?.context_length,
      e.meta?.n_ctx_train,
    ),
    vision:
      (typeof caps?.vision === 'boolean' ? caps.vision : undefined) ??
      includesAny(caps, ['vision', 'image']) ??
      includesAny(inputs, ['image']),
    tools:
      (typeof caps?.function_calling === 'boolean' ? caps.function_calling : undefined) ??
      includesAny(caps, ['tools', 'tool_use', 'function_calling']) ??
      includesAny(e.supported_parameters, ['tools']),
    reasoning: includesAny(e.supported_parameters, ['reasoning']) ?? includesAny(caps, ['thinking', 'reasoning']),
    free: id.endsWith(':free') || priced || undefined,
    source: 'api',
  };
}

function entriesOf(data: any): any[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.models)) return data.models;
  throw new DiscoveryError('bad-response', 'The server returned an unexpected model list.');
}

// ── Adapters ─────────────────────────────────────────────────────────────────

async function listGeneric(t: DiscoveryTarget, opts: DiscoveryOptions): Promise<ModelInfo[]> {
  const data = await requestJson(t, joinUrl(t.baseUrl, 'models'), opts);
  return entriesOf(data).map(parseGenericEntry).filter((m): m is ModelInfo => !!m);
}

async function listAnthropic(t: DiscoveryTarget, opts: DiscoveryOptions): Promise<ModelInfo[]> {
  const out: ModelInfo[] = [];
  let after: string | undefined;
  for (let page = 0; page < 10; page++) {
    const url = joinUrl(t.baseUrl, `models?limit=1000${after ? `&after_id=${encodeURIComponent(after)}` : ''}`);
    const data = await requestJson(t, url, opts);
    for (const e of entriesOf(data)) {
      if (typeof e?.id === 'string') out.push({ id: e.id, label: e.display_name, source: 'none' });
    }
    if (!data?.has_more || !data?.last_id) break;
    after = data.last_id;
  }
  return out;
}

async function listLMStudio(t: DiscoveryTarget, opts: DiscoveryOptions): Promise<ModelInfo[]> {
  const root = serverRoot(t.baseUrl);
  const parse = (e: any): ModelInfo | null => {
    const id = e?.key ?? e?.id ?? e?.model_key;
    if (typeof id !== 'string') return null;
    const type = String(e.type ?? '').toLowerCase();
    if (type.startsWith('embed')) return null;
    const caps = e.capabilities;
    const loadedCtx = Array.isArray(e.loaded_instances)
      ? num(...e.loaded_instances.map((i: any) => i?.config?.context_length ?? i?.context_length))
      : undefined;
    return {
      id,
      label: e.display_name ?? undefined,
      // Only a loaded model's context is what requests get; an unloaded model is
      // loaded on demand with LM Studio's default, not its maximum.
      contextTokens: num(loadedCtx, e.loaded_context_length),
      maxContextTokens: num(e.max_context_length),
      vision:
        (typeof caps?.vision === 'boolean' ? caps.vision : undefined) ??
        (type === 'vlm' ? true : type === 'llm' ? false : undefined) ??
        includesAny(caps, ['vision']),
      tools:
        (typeof caps?.trained_for_tool_use === 'boolean' ? caps.trained_for_tool_use : undefined) ??
        includesAny(caps, ['tool_use', 'tools']),
      // v1 REST: `capabilities.reasoning` is an object of allowed options when supported.
      reasoning: caps && typeof caps === 'object' && !Array.isArray(caps) && caps.reasoning ? true : undefined,
      loaded: Array.isArray(e.loaded_instances) ? e.loaded_instances.length > 0 : e.state ? e.state === 'loaded' : undefined,
      source: 'api',
    };
  };
  // Newest REST API first, then the older one, then the OpenAI-compatible list.
  for (const path of ['api/v1/models', 'api/v0/models']) {
    try {
      const data = await requestJson(t, joinUrl(root, path), opts);
      const models = entriesOf(data).map(parse).filter((m): m is ModelInfo => !!m);
      if (models.length) return models;
    } catch (error) {
      if (error instanceof DiscoveryError && error.kind !== 'no-model-list' && error.kind !== 'bad-response') throw error;
    }
  }
  return listGeneric(t, opts);
}

async function listOllama(t: DiscoveryTarget, opts: DiscoveryOptions): Promise<ModelInfo[]> {
  const root = serverRoot(t.baseUrl);
  const tags = await requestJson(t, joinUrl(root, 'api/tags'), opts);
  const names: string[] = entriesOf(tags)
    .map((m: any) => m?.name ?? m?.model)
    .filter((n: unknown): n is string => typeof n === 'string');
  // Running models and the context they were loaded with.
  const running = new Map<string, number | undefined>();
  try {
    const ps = await requestJson(t, joinUrl(root, 'api/ps'), opts);
    for (const m of entriesOf(ps)) running.set(m?.name ?? m?.model, num(m?.context_length));
  } catch {
    // older Ollama: no /api/ps
  }
  const details = new Map<string, any>();
  const queue = names.slice(0, OLLAMA_SHOW_LIMIT);
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let name = queue.shift(); name; name = queue.shift()) {
        try {
          details.set(name, await requestJson(t, joinUrl(root, 'api/show'), opts, { method: 'POST', body: { model: name } }));
        } catch {
          // keep the model without details
        }
      }
    }),
  );
  return names.map((id) => {
    const show = details.get(id);
    const caps = show?.capabilities;
    const isRunning = running.has(id);
    return {
      id,
      // What the OpenAI endpoint actually uses: the loaded context, else Ollama's default.
      contextTokens: running.get(id) ?? OLLAMA_DEFAULT_CONTEXT,
      vision: includesAny(caps, ['vision']),
      tools: includesAny(caps, ['tools']),
      reasoning: includesAny(caps, ['thinking']),
      loaded: isRunning,
      source: caps ? ('api' as const) : ('none' as const),
    };
  });
}

async function listLlamaCpp(t: DiscoveryTarget, opts: DiscoveryOptions): Promise<ModelInfo[]> {
  const models = await listGeneric(t, opts);
  try {
    const props = await requestJson(t, joinUrl(serverRoot(t.baseUrl), 'props'), opts);
    const ctx = num(props?.default_generation_settings?.n_ctx, props?.n_ctx);
    const vision = typeof props?.modalities?.vision === 'boolean' ? props.modalities.vision : undefined;
    return models.map((m) => ({ ...m, contextTokens: ctx ?? m.contextTokens, vision: vision ?? m.vision, loaded: true }));
  } catch {
    return models;
  }
}

async function listKobold(t: DiscoveryTarget, opts: DiscoveryOptions): Promise<ModelInfo[]> {
  const models = await listGeneric(t, opts);
  try {
    const r = await requestJson(t, joinUrl(serverRoot(t.baseUrl), 'api/extra/true_max_context_length'), opts);
    const ctx = num(r?.value);
    return models.map((m) => ({ ...m, contextTokens: ctx ?? m.contextTokens, loaded: true }));
  } catch {
    return models;
  }
}

// ── Public API ───────────────────────────────────────────────────────────────

/** List a provider's chat models, newest information first (loaded, then by id). */
export async function listModels(t: DiscoveryTarget, opts: DiscoveryOptions = {}): Promise<ModelInfo[]> {
  if (!t.baseUrl.trim()) throw new DiscoveryError('missing-input', 'Enter the base URL first.');
  if (t.spec.keyRequired && !t.apiKey) throw new DiscoveryError('missing-input', `Enter your ${t.spec.name} API key first.`);
  let models: ModelInfo[];
  switch (t.spec.discovery) {
    case 'none':
      throw new DiscoveryError('no-model-list', `${t.spec.name} has no model list endpoint.`, 'Type the model id by hand.');
    case 'anthropic':
      models = await listAnthropic(t, opts);
      break;
    case 'lmstudio':
      models = await listLMStudio(t, opts);
      break;
    case 'ollama':
      models = await listOllama(t, opts);
      break;
    case 'llamacpp':
      models = await listLlamaCpp(t, opts);
      break;
    case 'koboldcpp':
      models = await listKobold(t, opts);
      break;
    default:
      models = await listGeneric(t, opts);
  }
  const out = finish(models);
  if (!out.length) throw new DiscoveryError('bad-response', `${t.spec.name} returned no chat models.`, t.spec.kind === 'local' ? 'Load or download a model first.' : undefined);
  return out;
}

export interface ProbeResult {
  readonly ok: boolean;
  readonly latencyMs: number;
  readonly modelCount?: number;
  readonly error?: DiscoveryError;
}

/** Connection test: the model list is the cheapest call that proves key + server work. */
export async function probeProvider(t: DiscoveryTarget, opts: DiscoveryOptions = {}): Promise<ProbeResult> {
  const started = Date.now();
  try {
    const models = await listModels(t, opts);
    return { ok: true, latencyMs: Date.now() - started, modelCount: models.length };
  } catch (error) {
    if (opts.signal?.aborted) throw error;
    const e = error instanceof DiscoveryError ? error : new DiscoveryError('http', String(error));
    // A server without a model list is still reachable.
    return { ok: e.kind === 'no-model-list', latencyMs: Date.now() - started, error: e };
  }
}

/** Find running local servers on their default addresses. */
export async function detectLocalServers(
  opts: DiscoveryOptions = {},
  specs: readonly ProviderSpec[] = PROVIDERS.filter((p) => p.kind === 'local'),
): Promise<{ spec: ProviderSpec; baseUrl: string; modelCount?: number; blocked?: boolean }[]> {
  const results = await Promise.all(
    specs.map(async (spec) => {
      const r = await probeProvider({ spec, baseUrl: spec.baseUrl }, { ...opts, timeoutMs: opts.timeoutMs ?? 1500 });
      if (r.ok) return { spec, baseUrl: spec.baseUrl, modelCount: r.modelCount };
      if (r.error?.kind === 'blocked-origin') return { spec, baseUrl: spec.baseUrl, blocked: true };
      return null;
    }),
  );
  // Several servers share port 8080; keep the first match per address.
  const seen = new Set<string>();
  return results.filter((r): r is NonNullable<typeof r> => {
    if (!r || seen.has(r.baseUrl)) return false;
    seen.add(r.baseUrl);
    return true;
  });
}

/**
 * Current context window of the configured model. Local servers are asked
 * (the loaded context can change between runs); cloud models use the cached
 * value. Undefined when unknown.
 */
export async function fetchContextTokens(model: DPHModelConfig, opts: DiscoveryOptions = {}): Promise<number | undefined> {
  if (!model.isLocal || !model.baseUrl) return model.contextTokens;
  // Built-in server, or a user-defined one described by the model config itself.
  const spec: ProviderSpec = getProviderSpec(model.provider) ?? {
    id: model.provider,
    name: model.provider,
    kind: 'local',
    region: 'local',
    protocol: model.protocol === 'anthropic' ? 'anthropic' : 'openai',
    baseUrl: model.baseUrl,
    keyRequired: false,
    discovery: model.discovery ?? 'openai',
    rateLimitDelayMs: 300,
  };
  try {
    const models = await listModels({ spec, baseUrl: model.baseUrl, apiKey: model.apiKey }, { ...opts, timeoutMs: opts.timeoutMs ?? 3000 });
    return models.find((m) => m.id === model.modelName)?.contextTokens ?? model.contextTokens;
  } catch {
    return model.contextTokens;
  }
}
