/**
 * @darkpatternhunter/inference — Provider factory and exports.
 *
 * The factory `createProvider(modelConfig)` picks the right provider
 * implementation based on `modelConfig.provider`.
 */

import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import type { InferenceProvider } from './provider.js';
import { createOpenAIProvider } from './openai-provider.js';
import { createAnthropicProvider } from './anthropic-provider.js';
import { createOpenRouterProvider } from './openrouter-provider.js';
import { createAzureProvider } from './azure-provider.js';
import { createLMStudioProvider } from './lmstudio-provider.js';
import { createUITarsProvider } from './ui-tars-provider.js';

export type { InferenceProvider, ProviderChatRequest, ProviderChatResponse, ProviderMessage, ProviderMessagePart } from './provider.js';
export { createOpenAIProvider, toOpenAIMessages, getOpenAIResponseFormat, buildOpenAIClientOptions, applyNoThink } from './openai-provider.js';
export { createAnthropicProvider, toAnthropicMessages } from './anthropic-provider.js';
export { createOpenRouterProvider } from './openrouter-provider.js';
export { createAzureProvider } from './azure-provider.js';
export { createLMStudioProvider } from './lmstudio-provider.js';
export { createUITarsProvider } from './ui-tars-provider.js';
export {
  discoverLMStudioModels,
  isLMStudioServerRunning,
  getFirstAvailableModel,
  getModelIds,
  LM_STUDIO_DEFAULT_HOST,
  LM_STUDIO_MODELS_ENDPOINT,
} from './lmstudio-discovery.js';
export type {
  LMStudioModel,
  LMStudioModelsResponse,
  ModelDiscoveryResult,
} from './lmstudio-discovery.js';

/**
 * Create the appropriate provider for the given model config.
 *
 * Behaviorally equivalent: legacy `createChatClient()` dispatcher.
 *
 * Provider routing:
 *   - `openai`     → OpenAI SDK with custom baseURL
 *   - `openrouter` → OpenAI SDK + extra HTTP-Referer/X-Title headers
 *   - `anthropic`  → Anthropic SDK (image envelope converted)
 *   - `azure`      → AzureOpenAI SDK (keyless or key-based) — async factory
 *   - `gemini`     → OpenAI SDK against generativelanguage.googleapis.com
 *   - `qwen`       → OpenAI SDK against dashscope.aliyuncs.com
 *   - `lmstudio`   → OpenAI SDK against http://localhost:1234/v1 (no auth)
 *   - `ui-tars`    → OpenAI SDK against http://localhost:8000/v1 (no auth)
 *   - `vllm`       → OpenAI SDK against http://localhost:8000/v1 (no auth)
 *
 * @param modelConfig - Resolved model config
 */
export function createProvider(modelConfig: DPHModelConfig): InferenceProvider {
  switch (modelConfig.provider) {
    case 'openai':
    case 'gemini':
    case 'qwen':
    case 'vllm':
      // All OpenAI-compatible: OpenAI SDK with custom baseURL.
      return createOpenAIProvider(modelConfig);
    case 'openrouter':
      return createOpenRouterProvider(modelConfig);
    case 'anthropic':
      return createAnthropicProvider(modelConfig);
    case 'lmstudio':
      return createLMStudioProvider(modelConfig);
    case 'ui-tars':
      return createUITarsProvider(modelConfig);
    case 'azure':
      // Azure factory is async (may dynamically import @azure/identity).
      // Synchronous factory callers should call createAzureProvider() directly
      // or use createProviderAsync(). Here we throw to surface the issue.
      throw new Error(
        'Azure provider requires async initialization. Use createProviderAsync() or createAzureProvider() directly.',
      );
    default:
      throw new Error(`Unknown provider: ${modelConfig.provider as string}`);
  }
}

/**
 * Async provider factory — required for Azure (which may import @azure/identity).
 */
export async function createProviderAsync(modelConfig: DPHModelConfig): Promise<InferenceProvider> {
  if (modelConfig.provider === 'azure') {
    return createAzureProvider(modelConfig);
  }
  return createProvider(modelConfig);
}
