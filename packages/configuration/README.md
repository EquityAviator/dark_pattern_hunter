# @darkpatternhunter/configuration

Dark Pattern Hunter configuration: DPH env vars, model config, provider config, AI config.

This package is the SINGLE source of truth for:

- **Env vars** — DPH-native names (`DPH_AI_PROVIDER`, `DPH_SCAN_MAX_VIEWPORTS`, etc.) with legacy compat for `MIDSCENE_*` and `OPENAI_*` vars.
- **Model config** — `DPHModelConfig` type, `resolveModelConfig(intent)`, provider defaults.
- **AI config** — chrome.storage-backed user AI config (replaces `apps/chrome-extension/src/utils/aiConfig.ts`).

## Migration target

Replaces:

- `packages/shared/src/env/types.ts` (~150 env vars)
- `packages/shared/src/env/model-config-manager.ts`
- `packages/shared/src/env/decide-model-config.ts`
- `packages/shared/src/env/global-config-manager.ts`
- `apps/chrome-extension/src/utils/aiConfig.ts`

## Behavioral improvements over legacy

- Removes invalid default `google/gemma-4-31b-it:free` (was never a real model).
- Consolidates provider defaults into a single `PROVIDER_DEFAULTS` table.
- DPH-native intent names (`detection`, `verification`, `observation`) replace Midscene's (`VQA`, `planning`, `grounding`).
- Legacy `MIDSCENE_*` env vars are read via an explicit compat layer (not silently mixed).

## Usage

```ts
import {
  getEnvValue,
  resolveModelConfig,
  getActiveModelConfig,
  DPH_ENV_VARS,
} from '@darkpatternhunter/configuration';

const maxViewports = Number(getEnvValue(DPH_ENV_VARS.SCAN_MAX_VIEWPORTS) || '6');
const modelConfig = await getActiveModelConfig();
```

## License

MIT
