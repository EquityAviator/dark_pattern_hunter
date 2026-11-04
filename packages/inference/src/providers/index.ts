/**
 * @darkpatternhunter/inference — Provider factory and exports.
 *
 * `createProvider(modelConfig)` picks the client by wire protocol, not by
 * vendor: every provider in the registry (cloud and local) speaks either the
 * OpenAI chat-completions protocol or the Anthropic Messages protocol. Vendor
 * specifics (base URL, attribution headers, placeholder key for local
 * servers) are already in the model config built by the settings resolver.
 */

import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import type { InferenceProvider } from './provider.js';
import { createOpenAIProvider } from './openai-provider.js';
import { createAnthropicProvider } from './anthropic-provider.js';
import { createAzureProvider } from './azure-provider.js';

export type { InferenceProvider, ProviderChatRequest, ProviderChatResponse, ProviderMessage, ProviderMessagePart } from './provider.js';
export { createOpenAIProvider, toOpenAIMessages, getOpenAIResponseFormat, buildOpenAIClientOptions, applyNoThink } from './openai-provider.js';
export { createAnthropicProvider, toAnthropicMessages } from './anthropic-provider.js';
export { createAzureProvider } from './azure-provider.js';

/** Wire protocol of a model config (configs from env may omit it). */
function protocolOf(modelConfig: DPHModelConfig): 'openai' | 'anthropic' | 'azure' {
  if (modelConfig.protocol) return modelConfig.protocol;
  if (modelConfig.provider === 'anthropic') return 'anthropic';
  if (modelConfig.provider === 'azure') return 'azure';
  return 'openai';
}

/**
 * Create the client for a model config.
 *
 * Azure needs async initialisation (it may import @azure/identity): use
 * `createProviderAsync()` for it.
 */
export function createProvider(modelConfig: DPHModelConfig): InferenceProvider {
  switch (protocolOf(modelConfig)) {
    case 'anthropic':
      return createAnthropicProvider(modelConfig);
    case 'azure':
      throw new Error(
        'Azure provider requires async initialization. Use createProviderAsync() or createAzureProvider() directly.',
      );
    default:
      return createOpenAIProvider(modelConfig);
  }
}

/** Async provider factory — required for Azure (which may import @azure/identity). */
export async function createProviderAsync(modelConfig: DPHModelConfig): Promise<InferenceProvider> {
  if (protocolOf(modelConfig) === 'azure') {
    return createAzureProvider(modelConfig);
  }
  return createProvider(modelConfig);
}
