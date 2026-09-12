/**
 * @darkpatternhunter/inference — LM Studio provider.
 *
 * LM Studio exposes an OpenAI-compatible API at `http://localhost:1234/v1`.
 * No API key is required (it accepts any string).
 *
 * Behaviorally equivalent: legacy `aiConfigToModelConfig()` for provider
 * `'lmstudio'` — uses `PROVIDER_DEFAULTS.lmstudio.baseUrl` and a placeholder
 * API key.
 *
 * This provider delegates to `createOpenAIProvider()`.
 */

import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import { PROVIDER_DEFAULTS } from '@darkpatternhunter/configuration';
import type { InferenceProvider } from './provider.js';
import { createOpenAIProvider } from './openai-provider.js';

/**
 * Create the LM Studio provider.
 *
 * LM Studio is OpenAI-compatible — we delegate to the OpenAI provider with
 * the LM Studio default base URL and a placeholder API key.
 */
export function createLMStudioProvider(modelConfig: DPHModelConfig): InferenceProvider {
  const defaults = PROVIDER_DEFAULTS.lmstudio;
  const mergedConfig: DPHModelConfig = {
    ...modelConfig,
    baseUrl: modelConfig.baseUrl || defaults.baseUrl,
    apiKey: modelConfig.apiKey || 'not-needed',
  };
  return createOpenAIProvider(mergedConfig);
}
