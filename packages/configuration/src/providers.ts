/**
 * @darkpatternhunter/configuration — AI provider registry.
 *
 * The single source of truth for every model provider the extension can use:
 * the settings UI lists it, model discovery reads its `discovery` kind, the
 * runtime resolver builds request configs from it, and the inference / agent
 * clients pick their wire protocol from `protocol`.
 *
 * Adapted from Alibaba Page Agent's provider catalog
 * (`packages/extension/src/lib/providers.ts`, MIT — see THIRD_PARTY_NOTICES.md),
 * extended with Chinese and other vendors, local servers and per-provider
 * discovery / rate-limit data. Base URLs stay editable in the UI.
 */

export type ProviderKind = 'cloud' | 'local';

/** Wire protocol for chat requests. */
export type ProviderProtocol = 'openai' | 'anthropic';

/** Grouping in the provider picker. */
export type ProviderRegion = 'global' | 'china' | 'aggregator' | 'local';

/**
 * How to list models / read context length and capabilities:
 *   - `openai`     — `GET {base}/models` (OpenAI envelope; extra fields sniffed)
 *   - `anthropic`  — `GET {base}/models` with Anthropic headers, paged
 *   - `openrouter` — `GET {base}/models` with modalities / parameters / pricing
 *   - `lmstudio`   — `/api/v1/models` → `/api/v0/models` → `/v1/models`
 *   - `ollama`     — `/api/tags` + `/api/show`
 *   - `llamacpp`   — `/v1/models` + `/props`
 *   - `koboldcpp`  — `/v1/models` + `/api/extra/true_max_context_length`
 *   - `none`       — no model list; the user types the model id
 */
export type DiscoveryKind = 'openai' | 'anthropic' | 'openrouter' | 'lmstudio' | 'ollama' | 'llamacpp' | 'koboldcpp' | 'none';

export interface ProviderSpec {
  /** Stable id, persisted in settings and sent as `DPHModelConfig.provider`. */
  readonly id: string;
  readonly name: string;
  readonly kind: ProviderKind;
  readonly region: ProviderRegion;
  readonly protocol: ProviderProtocol;
  /** API root; chat goes to `{baseUrl}/chat/completions` or `{baseUrl}/messages`. */
  readonly baseUrl: string;
  readonly keyRequired: boolean;
  readonly keyPlaceholder?: string;
  /** Where to get a key (cloud) or the server's docs (local). */
  readonly docsUrl?: string;
  readonly hint?: string;
  readonly discovery: DiscoveryKind;
  /** Extra request headers (e.g. OpenRouter attribution). */
  readonly headers?: Readonly<Record<string, string>>;
  /** Minimum gap between requests. */
  readonly rateLimitDelayMs: number;
  /** Local servers: how to start it and let the extension in. */
  readonly setupHelp?: string;
  /** User-defined provider (from "Other"). */
  readonly custom?: boolean;
}

/** A provider the user defined with "Other". */
export interface CustomProviderDef {
  readonly id: string;
  readonly name: string;
  readonly kind: ProviderKind;
  readonly protocol: ProviderProtocol;
  readonly baseUrl: string;
  readonly keyRequired: boolean;
}

const cloud = (
  id: string,
  name: string,
  region: ProviderRegion,
  baseUrl: string,
  extra: Partial<ProviderSpec> = {},
): ProviderSpec => ({
  id,
  name,
  kind: 'cloud',
  region,
  protocol: 'openai',
  baseUrl,
  keyRequired: true,
  discovery: 'openai',
  rateLimitDelayMs: 500,
  ...extra,
});

const local = (
  id: string,
  name: string,
  baseUrl: string,
  discovery: DiscoveryKind,
  setupHelp: string,
  extra: Partial<ProviderSpec> = {},
): ProviderSpec => ({
  id,
  name,
  kind: 'local',
  region: 'local',
  protocol: 'openai',
  baseUrl,
  keyRequired: false,
  discovery,
  rateLimitDelayMs: 300,
  setupHelp,
  ...extra,
});

export const PROVIDERS: readonly ProviderSpec[] = Object.freeze([
  // ── Global vendors ─────────────────────────────────────────────────────────
  cloud('openai', 'OpenAI', 'global', 'https://api.openai.com/v1', {
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://platform.openai.com/api-keys',
  }),
  cloud('anthropic', 'Anthropic (Claude)', 'global', 'https://api.anthropic.com/v1', {
    protocol: 'anthropic',
    discovery: 'anthropic',
    keyPlaceholder: 'sk-ant-...',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    rateLimitDelayMs: 1000,
    hint: 'Native Anthropic Messages API.',
  }),
  cloud('gemini', 'Google Gemini', 'global', 'https://generativelanguage.googleapis.com/v1beta/openai', {
    keyPlaceholder: 'AIza...',
    docsUrl: 'https://aistudio.google.com/app/apikey',
    hint: 'Google’s OpenAI-compatible endpoint.',
  }),
  cloud('xai', 'xAI (Grok)', 'global', 'https://api.x.ai/v1', {
    keyPlaceholder: 'xai-...',
    docsUrl: 'https://console.x.ai/',
  }),
  cloud('mistral', 'Mistral', 'global', 'https://api.mistral.ai/v1', {
    docsUrl: 'https://console.mistral.ai/api-keys',
  }),
  cloud('cohere', 'Cohere', 'global', 'https://api.cohere.ai/compatibility/v1', {
    docsUrl: 'https://dashboard.cohere.com/api-keys',
    hint: 'Cohere’s OpenAI compatibility endpoint.',
  }),
  cloud('perplexity', 'Perplexity', 'global', 'https://api.perplexity.ai', {
    discovery: 'none',
    keyPlaceholder: 'pplx-...',
    docsUrl: 'https://www.perplexity.ai/settings/api',
    hint: 'No model list endpoint — enter a model id such as sonar or sonar-pro.',
  }),

  // ── China ──────────────────────────────────────────────────────────────────
  cloud('deepseek', 'DeepSeek', 'china', 'https://api.deepseek.com/v1', {
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://platform.deepseek.com/api_keys',
  }),
  cloud('qwen', 'Alibaba Qwen (DashScope, China)', 'china', 'https://dashscope.aliyuncs.com/compatible-mode/v1', {
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://bailian.console.aliyun.com/',
  }),
  cloud('qwen-intl', 'Alibaba Qwen (DashScope, International)', 'china', 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', {
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://bailian.console.aliyun.com/',
    hint: 'International endpoint; mainland China accounts use the China entry.',
  }),
  cloud('moonshot', 'Moonshot Kimi (China)', 'china', 'https://api.moonshot.cn/v1', {
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://platform.moonshot.cn/console/api-keys',
  }),
  cloud('moonshot-intl', 'Moonshot Kimi (International)', 'china', 'https://api.moonshot.ai/v1', {
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://platform.moonshot.ai/console/api-keys',
  }),
  cloud('zhipu', 'Zhipu GLM (BigModel, China)', 'china', 'https://open.bigmodel.cn/api/paas/v4', {
    docsUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
  }),
  cloud('zai', 'Z.ai GLM (International)', 'china', 'https://api.z.ai/api/paas/v4', {
    docsUrl: 'https://z.ai/manage-apikey/apikey-list',
  }),
  cloud('minimax', 'MiniMax (International)', 'china', 'https://api.minimax.io/v1', {
    docsUrl: 'https://platform.minimax.io/',
  }),
  cloud('minimax-cn', 'MiniMax (China)', 'china', 'https://api.minimaxi.com/v1', {
    docsUrl: 'https://platform.minimaxi.com/',
  }),
  cloud('doubao', 'ByteDance Doubao (Volcengine Ark)', 'china', 'https://ark.cn-beijing.volces.com/api/v3', {
    docsUrl: 'https://console.volcengine.com/ark',
    hint: 'Model ids may be endpoint ids (ep-…) from the Ark console.',
  }),
  cloud('byteplus', 'BytePlus ModelArk (International)', 'china', 'https://ark.ap-southeast.bytepluses.com/api/v3', {
    docsUrl: 'https://console.byteplus.com/ark',
  }),
  cloud('qianfan', 'Baidu Qianfan (ERNIE)', 'china', 'https://qianfan.baidubce.com/v2', {
    docsUrl: 'https://console.bce.baidu.com/qianfan/',
  }),
  cloud('hunyuan', 'Tencent Hunyuan', 'china', 'https://api.hunyuan.cloud.tencent.com/v1', {
    docsUrl: 'https://console.cloud.tencent.com/hunyuan/api-key',
    hint: 'Tencent’s OpenAI-compatible endpoint — check the base URL against your console if requests fail.',
  }),
  cloud('stepfun', 'StepFun', 'china', 'https://api.stepfun.com/v1', {
    docsUrl: 'https://platform.stepfun.com/interface-key',
  }),
  cloud('yi', '01.AI Yi', 'china', 'https://api.lingyiwanwu.com/v1', {
    docsUrl: 'https://platform.lingyiwanwu.com/apikeys',
  }),
  cloud('baichuan', 'Baichuan', 'china', 'https://api.baichuan-ai.com/v1', {
    docsUrl: 'https://platform.baichuan-ai.com/console/apikey',
  }),
  cloud('spark', 'iFlytek Spark', 'china', 'https://spark-api-open.xf-yun.com/v1', {
    discovery: 'none',
    docsUrl: 'https://console.xfyun.cn/services/bm4',
    hint: 'Use the HTTP “APIPassword” as the key; enter the model id (e.g. 4.0Ultra).',
  }),
  cloud('siliconflow', 'SiliconFlow (China)', 'china', 'https://api.siliconflow.cn/v1', {
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://cloud.siliconflow.cn/account/ak',
  }),
  cloud('siliconflow-intl', 'SiliconFlow (International)', 'china', 'https://api.siliconflow.com/v1', {
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://cloud.siliconflow.com/account/ak',
  }),
  cloud('modelscope', 'ModelScope', 'china', 'https://api-inference.modelscope.cn/v1', {
    docsUrl: 'https://modelscope.cn/my/myaccesstoken',
  }),

  // ── Aggregators and inference clouds ──────────────────────────────────────
  cloud('openrouter', 'OpenRouter', 'aggregator', 'https://openrouter.ai/api/v1', {
    discovery: 'openrouter',
    keyPlaceholder: 'sk-or-...',
    docsUrl: 'https://openrouter.ai/keys',
    headers: { 'HTTP-Referer': 'chrome-extension://dark-pattern-hunter', 'X-Title': 'Dark Pattern Hunter' },
    hint: 'One key routes to many vendors; free models are tagged.',
  }),
  cloud('groq', 'Groq', 'aggregator', 'https://api.groq.com/openai/v1', {
    keyPlaceholder: 'gsk_...',
    docsUrl: 'https://console.groq.com/keys',
  }),
  cloud('together', 'Together AI', 'aggregator', 'https://api.together.xyz/v1', {
    docsUrl: 'https://api.together.ai/settings/api-keys',
  }),
  cloud('fireworks', 'Fireworks AI', 'aggregator', 'https://api.fireworks.ai/inference/v1', {
    docsUrl: 'https://fireworks.ai/api-keys',
  }),
  cloud('deepinfra', 'DeepInfra', 'aggregator', 'https://api.deepinfra.com/v1/openai', {
    docsUrl: 'https://deepinfra.com/dash/api_keys',
  }),
  cloud('huggingface', 'Hugging Face Inference', 'aggregator', 'https://router.huggingface.co/v1', {
    keyPlaceholder: 'hf_...',
    docsUrl: 'https://huggingface.co/settings/tokens',
  }),
  cloud('cerebras', 'Cerebras', 'aggregator', 'https://api.cerebras.ai/v1', {
    keyPlaceholder: 'csk-...',
    docsUrl: 'https://cloud.cerebras.ai/',
  }),
  cloud('sambanova', 'SambaNova', 'aggregator', 'https://api.sambanova.ai/v1', {
    docsUrl: 'https://cloud.sambanova.ai/apis',
  }),
  cloud('nvidia', 'NVIDIA NIM', 'aggregator', 'https://integrate.api.nvidia.com/v1', {
    keyPlaceholder: 'nvapi-...',
    docsUrl: 'https://build.nvidia.com/',
  }),
  cloud('novita', 'Novita AI', 'aggregator', 'https://api.novita.ai/openai', {
    docsUrl: 'https://novita.ai/settings/key-management',
  }),
  cloud('hyperbolic', 'Hyperbolic', 'aggregator', 'https://api.hyperbolic.xyz/v1', {
    docsUrl: 'https://app.hyperbolic.xyz/settings',
  }),
  cloud('nebius', 'Nebius AI Studio', 'aggregator', 'https://api.studio.nebius.com/v1', {
    docsUrl: 'https://studio.nebius.com/settings/api-keys',
  }),

  // ── Local servers ──────────────────────────────────────────────────────────
  local('lmstudio', 'LM Studio', 'http://localhost:1234/v1', 'lmstudio',
    'Open LM Studio → Developer → start the server; turn on “Enable CORS”. Load a model.',
    { docsUrl: 'https://lmstudio.ai/docs/developer' }),
  local('ollama', 'Ollama', 'http://localhost:11434/v1', 'ollama',
    'Ollama rejects browser extensions until you allow them: set OLLAMA_ORIGINS=chrome-extension://* and restart Ollama. Windows: setx OLLAMA_ORIGINS "chrome-extension://*" then quit and reopen Ollama. macOS: launchctl setenv OLLAMA_ORIGINS "chrome-extension://*". Linux (systemd): add Environment="OLLAMA_ORIGINS=chrome-extension://*" to the ollama service.',
    { docsUrl: 'https://docs.ollama.com/faq' }),
  local('llamacpp', 'llama.cpp (llama-server)', 'http://localhost:8080/v1', 'llamacpp',
    'Start: llama-server -m model.gguf --port 8080 --jinja (add --mmproj for vision). Use --api-key to require a key.',
    { docsUrl: 'https://github.com/ggml-org/llama.cpp/tree/master/tools/server' }),
  local('vllm', 'vLLM', 'http://localhost:8000/v1', 'openai',
    'Start: vllm serve <model> --port 8000 (add --allowed-origins if the extension is refused).',
    { docsUrl: 'https://docs.vllm.ai/en/latest/serving/openai_compatible_server.html' }),
  local('unsloth', 'Unsloth Studio', 'http://localhost:8888/v1', 'openai',
    'Start: unsloth studio -p 8888, load a model, and paste the API key Studio prints.',
    { keyRequired: true, docsUrl: 'https://unsloth.ai/docs/basics/api' }),
  local('jan', 'Jan', 'http://localhost:1337/v1', 'openai',
    'Jan → Settings → Local API Server → start it (check the port shown there).',
    { docsUrl: 'https://jan.ai/docs' }),
  local('localai', 'LocalAI', 'http://localhost:8080/v1', 'openai',
    'Start LocalAI (default port 8080); enable CORS if the extension is refused.',
    { docsUrl: 'https://localai.io/' }),
  local('textgen', 'text-generation-webui', 'http://localhost:5000/v1', 'openai',
    'Start with --api (OpenAI-compatible API on port 5000).',
    { docsUrl: 'https://github.com/oobabooga/text-generation-webui' }),
  local('koboldcpp', 'KoboldCpp', 'http://localhost:5001/v1', 'koboldcpp',
    'Start KoboldCpp (default port 5001).',
    { docsUrl: 'https://github.com/LostRuins/koboldcpp' }),
  local('gpt4all', 'GPT4All', 'http://localhost:4891/v1', 'openai',
    'GPT4All → Settings → enable the Local API Server (port 4891).',
    { docsUrl: 'https://docs.gpt4all.io/' }),
]);

/** Picker entries that open the "Other" form. */
export const OTHER_CLOUD_ID = 'other-cloud';
export const OTHER_LOCAL_ID = 'other-local';

const BY_ID = new Map(PROVIDERS.map((p) => [p.id, p]));

/** Spec for a built-in or user-defined provider. */
export function getProviderSpec(
  id: string | undefined,
  custom: readonly CustomProviderDef[] = [],
): ProviderSpec | undefined {
  if (!id) return undefined;
  const builtIn = BY_ID.get(id);
  if (builtIn) return builtIn;
  const def = custom.find((c) => c.id === id);
  return def ? customToSpec(def) : undefined;
}

export function customToSpec(def: CustomProviderDef): ProviderSpec {
  return {
    id: def.id,
    name: def.name || def.id,
    kind: def.kind,
    region: def.kind === 'local' ? 'local' : 'global',
    protocol: def.protocol,
    baseUrl: def.baseUrl,
    keyRequired: def.keyRequired,
    discovery: def.protocol === 'anthropic' ? 'anthropic' : 'openai',
    rateLimitDelayMs: def.kind === 'local' ? 300 : 500,
    custom: true,
  };
}

export function isBuiltInProvider(id: string): boolean {
  return BY_ID.has(id);
}

/** Validate a custom provider id: lowercase, starts with a letter, not a built-in id. */
export function validateProviderId(id: string): string | null {
  if (!id.trim()) return 'Provider ID is required.';
  if (!/^[a-z][a-z0-9-]*$/.test(id)) return 'Use lowercase letters, digits and dashes, starting with a letter.';
  if (BY_ID.has(id) || id === OTHER_CLOUD_ID || id === OTHER_LOCAL_ID) return 'This id is taken by a built-in provider.';
  return null;
}

/** Validate a base URL without being strict about the path. */
export function validateBaseUrl(url: string): string | null {
  if (!url.trim()) return 'Base URL is required.';
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return 'Enter a full URL, e.g. https://gateway.example/v1';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'URL must start with http:// or https://';
  return null;
}

/**
 * The one base-URL rule: trim trailing slashes; for local OpenAI-style
 * servers a bare `host:port` gets `/v1` (users often paste the address
 * without it).
 */
export function normalizeBaseUrl(spec: Pick<ProviderSpec, 'kind' | 'protocol'>, url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (spec.kind === 'local' && spec.protocol === 'openai') {
    try {
      const u = new URL(trimmed);
      if (u.pathname === '' || u.pathname === '/') return `${trimmed}/v1`;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

/** Server root without the API version path (for native endpoints like /api/tags). */
export function serverRoot(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '').replace(/\/(v\d+|api\/v\d+)$/, '');
}

export function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}
