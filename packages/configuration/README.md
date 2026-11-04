# @darkpatternhunter/configuration

Dark Pattern Hunter configuration: the AI provider registry, the AI settings record, model config resolution, env vars and logging.

This package is the single source of truth for:

- **Provider registry** (`providers.ts`). Every cloud vendor (global, Chinese, aggregators) and every local server (LM Studio, Ollama, llama.cpp, vLLM, Unsloth Studio, Jan, LocalAI, text-generation-webui, KoboldCpp, GPT4All) the extension can use. Each entry gives the base URL, protocol (OpenAI or Anthropic), key requirement, model-discovery kind, headers, rate limit and setup help. Adapted from Alibaba Page Agent's provider catalog (MIT).
- **AI settings v2** (`ai-settings.ts`). One `chrome.storage.local` record (`dph-ai-settings`) holding:
  - the active model;
  - per-provider keys, base URLs, cached model lists and per-model overrides;
  - user-defined ("Other") providers;
  - per-role models (`detection`, `navigator`).

  Older storage layouts are migrated once.
- **Runtime resolution.** `resolveActiveModel()` / `getActiveModelConfig()` build the `DPHModelConfig` that every feature uses. `assessAISettings()` is the shared readiness check.
- **Env vars** (`env-vars.ts`). DPH-native names (`DPH_AI_PROVIDER`, `DPH_SCAN_MAX_VIEWPORTS`, …) with compatibility for `MIDSCENE_*` / `OPENAI_*`. `resolveModelConfig()` builds a config from env for the Node CLI; any registry provider id works.

Model lists, connection tests and local-server detection live in `@darkpatternhunter/inference` (`discovery/`).

## Usage

```ts
import { getActiveModelConfig, loadAISettings, assessAISettings } from '@darkpatternhunter/configuration';

const model = await getActiveModelConfig();              // detection model
const navigator = await getActiveModelConfig('navigator'); // Journey agent (falls back to the active model)
const { configured, reason } = assessAISettings(await loadAISettings());
```

## License

MIT
