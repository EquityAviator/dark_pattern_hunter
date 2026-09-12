/**
 * @darkpatternhunter/inference — UI-TARS via vLLM provider.
 *
 * UI-TARS is a local model served via vLLM at `http://localhost:8000/v1`.
 * No API key is required (vLLM accepts any string).
 *
 * Behaviorally equivalent: legacy `aiConfigToModelConfig()` for provider
 * `'ui-tars'` — uses `PROVIDER_DEFAULTS['ui-tars'].baseUrl`, a placeholder
 * API key, and `vlMode === 'vlm-ui-tars'` (which forces `temperature: 0.0`).
 *
 * This provider delegates to `createOpenAIProvider()`.
 */

import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import { PROVIDER_DEFAULTS } from '@darkpatternhunter/configuration';
import type { InferenceProvider } from './provider.js';
import { createOpenAIProvider } from './openai-provider.js';

/**
 * Create the UI-TARS (vLLM) provider.
 */
export function createUITarsProvider(modelConfig: DPHModelConfig): InferenceProvider {
  const defaults = PROVIDER_DEFAULTS['ui-tars'];
  const mergedConfig: DPHModelConfig = {
    ...modelConfig,
    baseUrl: modelConfig.baseUrl || defaults.baseUrl,
    apiKey: modelConfig.apiKey || 'not-needed',
  };
  return createOpenAIProvider(mergedConfig);
}
