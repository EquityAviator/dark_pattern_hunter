# Plan: Model provider settings (Cloud AI and Local AI)

Status: **built** (2026-11-05, branch `feat/journey-agent`). The plan was approved with
one addition: more Chinese and other providers.

**What shipped**

- **44 built-in providers:**
  - Global (7): OpenAI, Anthropic, Gemini, xAI, Mistral, Cohere, Perplexity.
  - China (20): DeepSeek, Qwen CN/Intl, Moonshot Kimi CN/Intl, Zhipu GLM, Z.ai, MiniMax
    Intl/CN, Doubao (Volcengine Ark), BytePlus ModelArk, Baidu Qianfan, Tencent Hunyuan,
    StepFun, 01.AI Yi, Baichuan, iFlytek Spark, SiliconFlow CN/Intl, ModelScope.
  - Aggregators and inference clouds (12): OpenRouter, Groq, Together, Fireworks,
    DeepInfra, Hugging Face, Cerebras, SambaNova, NVIDIA NIM, Novita, Hyperbolic, Nebius.
  - Local servers (10): LM Studio, Ollama, llama.cpp, vLLM, Unsloth Studio, Jan, LocalAI,
    text-generation-webui, KoboldCpp, GPT4All.
  - Plus "Other" in both tabs.
- **Code:** `packages/configuration/src/{providers,ai-settings}.ts`,
  `packages/inference/src/discovery/`, `apps/chrome-extension/src/extension/settings/model/`.

**How it was verified**

- Unit tests: configuration 28, inference discovery 15 (plus 177 inference in total),
  agent 171.
- Live check against the real LM Studio v1 REST API: 3 models, with correct
  vision/tools/reasoning.
- Live check against OpenRouter: 452 models, 308 with vision.
- A rejected DeepSeek key and a stopped Ollama each produce the right message.
- UI driven in Chrome: migration, local detection, model list, model choice, override,
  OpenRouter list, saving a custom provider.

**Deferred**

- **Azure OpenAI form.** The client still works from env (CLI) only.
- **Settings UI for the separate Journey navigator model.** Storage and runtime are done:
  `roles.navigator`; Journey uses `getActiveModelConfig('navigator')`.
- **LM Studio context.** Only the *loaded* context counts as the usable window. An
  unloaded model shows "up to N" and Journey plans with a safe default.

## 1. What is wrong today (from the code)

| # | Problem | Where |
|---|---|---|
| 1 | Only three hard-wired choices (OpenAI, OpenRouter, LM Studio), shown as radio buttons with one bespoke card each. | `extension/settings/index.tsx` |
| 2 | **OpenAI has no model choice.** The model is fixed to `gpt-4o`. | `utils/aiConfig.ts` `toDPHConfig` |
| 3 | **OpenRouter models are a hard-coded list of 6 `:free` ids.** Some no longer exist, and the UI default (`gemma-4-31b-it:free`) differs from the config default (`gemma-3-27b-it:free`). | `settings/index.tsx`, `configuration/ai-config.ts` |
| 4 | **One shared API-key slot** (`dph-ai-api-key`). Switching provider loses the other provider's key. | `configuration/ai-config.ts` |
| 5 | **Three config shapes for one setting:** UI `AIConfig` → `DPHAIConfig` → `DPHModelConfig`, plus two legacy migrations. Every change must be written three times. | `utils/aiConfig.ts`, `configuration/*` |
| 6 | **Provider support exists but cannot be reached:** Anthropic, Gemini, Qwen, Azure, vLLM and UI-TARS clients are implemented in `inference`, but the UI cannot select them. | `inference/providers/index.ts` |
| 7 | **Local = LM Studio only.** Discovery, status and context-length code are LM Studio-specific (`lmstudio-discovery.ts`; `resolveContextTokens` in the journey layer). | several |
| 8 | **The ready-state logic is duplicated** (`useGlobalAIConfig` and `useAIReadyState` contain the same 40 lines). | `hooks/useGlobalAIConfig.ts` |
| 9 | **The extension does not know what a model can do.** Vision support is a manual "disable images" flag, and tool calling (needed by Journey mode) is never checked. | `configuration`, `JourneyRunner` |
| 10 | The local base-URL `/v1` suffix is added in three places. | `ai-config.ts`, `openai-provider.ts`, `journey/llm-config.ts` |

## 2. Target user experience

```
Settings → AI model
┌───────────────────────────────────────────────────────────────┐
│  [ Cloud AI ]  [ Local AI ]                    (segmented tab) │
├───────────────────────────────────────────────────────────────┤
│ CLOUD                                                         │
│  Provider   [ OpenAI ▾ ]   (list + "Other (OpenAI-compatible)")│
│  API key    [ ••••••••••••   ]  Get a key ↗                    │
│  [ Show available models ]                                    │
│  Model      [ gpt-4o-mini        👁 vision  🛠 tools  128K ▾ ]  │
│  [ Test connection ]   ✓ Connected · 74 models · 0.6 s         │
├───────────────────────────────────────────────────────────────┤
│ LOCAL                                                         │
│  Server     [ Ollama ▾ ]  (LM Studio, Ollama, llama.cpp, vLLM, │
│                            Jan, Unsloth Studio, LocalAI, …,    │
│                            Other)                              │
│  Address    [ http://localhost:11434 ]   [ Detect running ]    │
│  API key    [ (only if the server needs one) ]                 │
│  [ Show available models ]                                    │
│  Model      [ qwen3.5:9b   👁 vision  🛠 tools  ctx 8,192 ▾ ]   │
│  ⚠ Ollama blocks extensions until OLLAMA_ORIGINS is set — how? │
└───────────────────────────────────────────────────────────────┘
Active model:  Ollama · qwen3.5:9b   (used by Live Guard, Dataset, Journey)
```

- **Other (cloud).** You enter a provider name, a base URL and an API key, and choose the
  protocol: OpenAI-compatible (default) or Anthropic-compatible. *Show available models*
  calls that endpoint's model list. If the endpoint has no model list, you can type a
  model id by hand.
- **Other (local).** Same fields, with the API key optional.
- **Model list badges:** vision (needed for screenshot detection), tools (needed for
  Journey mode), context length, reasoning, and loaded/unloaded for local servers.
  Models that cannot be used for a feature are greyed out for it, with the reason shown.
- **Keys are kept per provider.** Switching to Anthropic and back to OpenAI keeps both
  keys.
- **Detect running** probes the default ports of the known local servers and fills in the
  one it finds.
- **Error messages are server-specific.** An invalid key reads "Invalid API key". For a
  local server that is running but blocked by CORS, the message names the setting to
  change. For a server that isn't running: "Nothing answered on localhost:11434 — start
  Ollama".

## 3. Research: cloud providers (built-in list)

All of these are called straight from the extension. The manifest already grants
`<all_urls>`, so cross-origin calls from extension pages are allowed.

| Provider | Base URL | Auth | Model list | Capability info in the list | Chat protocol |
|---|---|---|---|---|---|
| OpenAI | `https://api.openai.com/v1` | `Authorization: Bearer` | `GET /models` | none (ids only) → curated hints | OpenAI |
| Anthropic | `https://api.anthropic.com/v1` | `x-api-key` + `anthropic-version` (+ `anthropic-dangerous-direct-browser-access: true` from a browser, already used by our client) | `GET /models` (paged: `limit`, `after_id`; newest first) | none → all current Claude models: vision + tools | Anthropic Messages |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | Bearer | `GET /models` (OpenAI-compat layer) | none → hints; native `GET /v1beta/models` has token limits | OpenAI-compat |
| OpenRouter | `https://openrouter.ai/api/v1` | Bearer | `GET /models` (no key needed) | **yes:** `architecture.input_modalities` (image), `supported_parameters` (tools), `context_length`, pricing (free = `:free` / price 0) | OpenAI |
| Groq | `https://api.groq.com/openai/v1` | Bearer | `GET /models` | `context_window` | OpenAI |
| Mistral | `https://api.mistral.ai/v1` | Bearer | `GET /models` | **yes:** `capabilities.vision`, `capabilities.function_calling`, `max_context_length` | OpenAI-compat |
| DeepSeek | `https://api.deepseek.com` | Bearer | `GET /models` | none | OpenAI |
| xAI (Grok) | `https://api.x.ai/v1` | Bearer | `GET /models` | none → hints | OpenAI |
| Together AI | `https://api.together.xyz/v1` | Bearer | `GET /models` | `type`, `context_length` | OpenAI |
| Alibaba Qwen (DashScope intl) | `https://dashscope-intl.aliyuncs.com/compatible-mode/v1` | Bearer | `GET /models` | none → hints | OpenAI |
| Azure OpenAI | per resource | `api-key` | deployments (per resource) | — | Azure (client exists); moved under *Other* with its own form (resource, deployment, api-version) |
| **Other** | user-given | Bearer / `x-api-key` / none | `GET {base}/models` | best effort | OpenAI-compatible or Anthropic-compatible |

Notes:
- **Capabilities.** When a list carries no capability data, a small curated hint table
  in code supplies it (for example `gpt-4o*`, `gpt-4.1*`, `gpt-5*`, `gemini-*`,
  `claude-*`, `grok-*vision*`, `qwen*-vl*`). Anything not matched is shown as
  *unknown*, never guessed. The user can override vision/tools per model.
- **Sources:** [Anthropic List Models](https://platform.claude.com/docs/en/api/models/list),
  [Gemini OpenAI compatibility](https://ai.google.dev/gemini-api/docs/openai),
  [OpenRouter models](https://openrouter.ai/docs/overview/models).
- **To check live while building:** the Groq / Mistral / DeepSeek / xAI / Together field
  names. Each adapter will get a recorded-response test from a real call.

## 4. Research: local AI servers

| Server | Default address | Model list (tried in order) | Context length | Vision / tools | Auth | Browser access (CORS) |
|---|---|---|---|---|---|---|
| **LM Studio** | `http://localhost:1234` | `/api/v1/models` (new REST) → `/api/v0/models` (deprecated, has `type: vlm`, `max_context_length`, loaded state, `capabilities`) → `/v1/models` | `loaded_context_length` / `max_context_length` | `type: vlm`; `capabilities: ["tool_use"]` | none (optional key in newer builds) | "Enable CORS" in Developer tab / `lms server start --cors` |
| **Ollama** | `http://localhost:11434` | `/api/tags` → `/v1/models` | `/api/show` → `model_info["<arch>.context_length"]`; runtime `num_ctx` | `/api/show` → `capabilities` (`vision`, `tools`, `thinking`) | none | **Blocked for extensions by default (403)** → set `OLLAMA_ORIGINS=chrome-extension://*` and restart. We show the exact command per OS |
| **llama.cpp** (`llama-server`) | `http://localhost:8080` | `/v1/models` (`meta.n_ctx_train`) | `/props` → `default_generation_settings.n_ctx` | vision when started with `--mmproj` (reported in `/props` `modalities`); tools need `--jinja` | `--api-key` optional | CORS enabled by default |
| **vLLM** | `http://localhost:8000` | `/v1/models` | `max_model_len` in the list | name hints / user override | `--api-key` optional | `--allowed-origins` |
| **Unsloth Studio** | `http://localhost:8888` | `/v1/models` | via its llama-server | from the loaded model | **API key generated by Studio (required)** | to verify live |
| **Jan** | `http://localhost:1337` (verify) | `/v1/models` | — | hints | optional key | setting in Jan |
| **LocalAI** | `http://localhost:8080` | `/v1/models` | — | hints | optional | `--cors` |
| **text-generation-webui** | `http://localhost:5000` | `/v1/models` | — | hints | optional | `--api --listen` |
| **KoboldCpp** | `http://localhost:5001` | `/v1/models` | `/api/extra/true_max_context_length` | hints | optional | enabled |
| **Other (local)** | user-given | `/v1/models` | — | user override | optional | — |

Sources: [Unsloth API endpoint docs](https://unsloth.ai/docs/basics/api.md),
[LM Studio REST API](https://lmstudio.ai/docs/developer/rest),
[LM Studio list models](https://lmstudio.ai/docs/developer/rest/list),
[Ollama CORS for extensions](https://localaimaster.com/blog/ollama-403-forbidden-cors).

All local servers above speak the OpenAI chat-completions protocol, so **one** chat client
serves all of them. Only *discovery* (model list, context length, capabilities) differs
per server, which is why the plan puts the per-server knowledge in small discovery
adapters, not in separate chat clients.

## 5. Architecture (one source of truth, no duplication)

### 5.1 Provider registry — `packages/configuration/src/providers/registry.ts`
A data table, not code paths. One entry per provider:

```ts
interface ProviderSpec {
  id: string                         // 'openai' | 'anthropic' | 'ollama' | … | 'custom-cloud' | 'custom-local'
  label: string
  kind: 'cloud' | 'local'
  protocol: 'openai' | 'anthropic' | 'azure'
  baseUrl?: string                   // default; local: default address
  auth: 'bearer' | 'x-api-key' | 'api-key-header' | 'none' | 'optional-bearer'
  keyUrl?: string                    // "Get a key" link
  discovery: DiscoveryId             // which adapter lists models / reads context
  extraHeaders?: Record<string, string>
  corsHelp?: string                  // local servers: how to allow the extension
}
```

Everything else reads this table: the settings UI, model discovery, the inference
provider factory, the Journey LLM mapping and the context-length lookup.

### 5.2 Settings storage v2 — `packages/configuration/src/ai-settings.ts`
One `chrome.storage.local` key, `dph-ai-settings`, schema-versioned:

```ts
interface AISettingsV2 {
  version: 2
  mode: 'cloud' | 'local'
  active: { providerId: string; modelId: string }       // what features use
  providers: Record<string, {                            // per-provider memory
    apiKey?: string; baseUrl?: string; label?: string;   // label/baseUrl for "Other"
    protocol?: 'openai' | 'anthropic'                    // for "Other"
    models?: ModelInfo[]; fetchedAt?: number             // cached list
    overrides?: Record<string, { vision?: boolean; tools?: boolean; contextTokens?: number }>
  }>
  roles?: { navigator?: { providerId: string; modelId: string } }  // Phase 4: separate Journey model
}
```

- **Migration:** a single function reads the old `dph-ai-*` keys (and the older legacy
  keys) once, writes v2 and removes the old keys. Old keys are not removed until v2 has
  been written and read back.
- `roles` is designed in now so Phase 4's "separate navigator model" needs no second
  storage change.

### 5.3 Model discovery — `packages/inference/src/discovery/`
```ts
interface ModelInfo { id; label?; contextTokens?; vision?: boolean; tools?: boolean;
                      reasoning?: boolean; loaded?: boolean; free?: boolean; source: 'api'|'hint'|'user' }
listModels(spec, creds, fetch?): Promise<Result<ModelInfo[], DiscoveryError>>
getContextTokens(spec, creds, modelId): Promise<number | undefined>
detectLocalServers(): Promise<{ providerId; baseUrl }[]>   // probes default ports, 1.5 s timeout each
```
Adapters: `openai-list` (generic `/models`), `anthropic`, `openrouter`, `mistral`,
`lmstudio`, `ollama`, `llamacpp`, `vllm`, `koboldcpp`, plus the capability-hints table.

`DiscoveryError` kinds — `invalid-key` | `blocked-by-cors` | `not-running` | `timeout` |
`no-model-list` | `http` — map to one message each, with server-specific fix text.

This **replaces** `lmstudio-discovery.ts`, `isLocalServerReachable`, the LM Studio branch
of `resolveContextTokens`, and the hard-coded OpenRouter list.

### 5.4 Runtime resolution — one function
`resolveActiveModel(settings, role = 'detection'): DPHModelConfig` builds the runtime config from the
registry and settings: base URL with exactly one `/v1` rule, headers, protocol, vision
flag from capabilities, and rate limit. The inference provider factory switches on
`spec.protocol` (3 cases) instead of 9 provider names. `toAgentLLMConfig` (Journey) reads
the same spec.

### 5.5 Readiness — one function
`getAIReadiness(settings)` → `{ ready, reason, canDetect (vision), canNavigate (tools) }`,
used by every panel. Local reachability is checked with the discovery adapter.
`useGlobalAIConfig` and `useAIReadyState` become one thin hook over it.

### 5.6 Code removed
- The UI `AIConfig` shape and its two mapping functions.
- `OPENROUTER_FREE_MODELS`.
- `lmstudio-discovery.ts`.
- The duplicated ready-state block.
- The three `/v1` suffix copies.
- Provider-name switches in `inference/providers/index.ts` and `journey/llm-config.ts`.

Existing calls (`getActiveModelConfig()`, `getRateLimitDelay()`) keep their signatures,
so Live Guard, Dataset Collection, auto-labeling and Journey need no changes beyond
imports.

## 6. Settings UI components

`extension/settings/model/`:
- `ModelSettingsCard`: Cloud/Local segmented tabs and the active-model summary.
- `ProviderPicker`: the provider list, plus the extra fields for "Other".
- `CredentialsField`: the API key or address, with a "Get a key" link.
- `ModelPicker`: the *Show available models* button and a searchable select with
  capability badges, a free/paid tag (OpenRouter), loaded state (local), manual id entry
  and per-model overrides.
- `ConnectionStatus`: *Test connection* (one tiny real request) and the error/fix messages.
- `LocalServerHelp`: CORS / start instructions per server.

The account card stays as is, and `settings/index.tsx` shrinks to layout only.

## 7. Using capabilities in features

| Feature | Needs | Behaviour when the active model lacks it |
|---|---|---|
| Live Guard quick scan, Dataset analysis, Journey vision scan | vision | warn in the panel; run text-only DOM prompt (`dom-only` variant already exists) |
| Journey navigator | tool calling | disable *Start journey* with the reason, until Phase 4's navigator role lets a different model drive |
| Journey prompt budget | context length | from discovery for every local server (not only LM Studio) |

## 8. Build order (each step tested before the next)

1. Registry, settings v2 and migration in `configuration`, with unit tests: v1 → v2
   migration, per-provider keys, custom providers.
2. Discovery adapters, the hints table and error mapping in `inference`, with unit tests
   on recorded responses for every provider. Then a live check against the servers you
   have: LM Studio, plus any of Ollama, llama.cpp or Unsloth that you install.
3. `resolveActiveModel`, the protocol-based provider factory, Journey `llm-config` and
   context tokens through discovery, with tests.
4. Readiness function and the single hook.
5. Settings UI components, replacing the three provider cards.
6. Capability gating in Live Guard, Dataset and Journey.
7. Remove dead code, update docs, and do a full build plus all test suites. Finally a
   manual end-to-end check: an OpenAI key, an OpenRouter key, LM Studio and one more
   local server.

## 9. Decisions for you

1. **Built-in cloud list.** Proposed: OpenAI, Anthropic, Google Gemini, OpenRouter,
   Groq, Mistral, DeepSeek, xAI, Together AI, Alibaba Qwen, and Other. Add or remove?
2. **Azure OpenAI.** Proposed: under "Other" with its own small form (resource,
   deployment, api-version), because Azure has no simple model list. Keep, drop, or make
   it a first-class entry?
3. **Local list.** Proposed: LM Studio, Ollama, llama.cpp, vLLM, Unsloth Studio, Jan,
   LocalAI, text-generation-webui, KoboldCpp, and Other.
4. **Separate Journey (navigator) model.** Store it now (recommended, no extra UI yet)
   and add the UI in Phase 4?
5. **Where keys live.** `chrome.storage.local` only (current behaviour, never synced).
   Keep as is?
