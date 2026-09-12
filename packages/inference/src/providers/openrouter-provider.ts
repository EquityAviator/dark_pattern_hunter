/**
 * @darkpatternhunter/inference — OpenRouter provider.
 *
 * OpenRouter is OpenAI-compatible, but requires two extra headers:
 *   - `HTTP-Referer` (set to the extension origin)
 *   - `X-Title` (set to "Dark Pattern Hunter")
 *
 * Behaviorally equivalent: legacy `PROVIDER_DEFAULTS.openrouter.headers` from
 * `@darkpatternhunter/configuration`.
 *
 * This provider delegates to `createOpenAIProvider()` with the extra headers
 * injected via `defaultHeaders`.
 */

import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import { PROVIDER_DEFAULTS } from '@darkpatternhunter/configuration';
import type { InferenceProvider } from './provider.js';
import { createOpenAIProvider } from './openai-provider.js';

/**
 * Create the OpenRouter provider.
 *
 * OpenRouter is OpenAI-compatible — we delegate to the OpenAI provider with
 * extra default headers (`HTTP-Referer` + `X-Title`).
 */
export function createOpenRouterProvider(modelConfig: DPHModelConfig): InferenceProvider {
  const headers = PROVIDER_DEFAULTS.openrouter.headers ?? {};
  // Inject the OpenRouter headers into the model config's extraConfig.headers
  // so that buildOpenAIClientOptions picks them up.
  const extraConfig = (modelConfig.extraConfig ?? {}) as Record<string, unknown>;
  const existingHeaders = (extraConfig.headers as Record<string, string> | undefined) ?? {};
  const mergedConfig: DPHModelConfig = {
    ...modelConfig,
    extraConfig: {
      ...extraConfig,
      headers: { ...existingHeaders, ...headers },
    },
  };
  return createOpenAIProvider(mergedConfig);
}
