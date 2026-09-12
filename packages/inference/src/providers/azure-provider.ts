/**
 * @darkpatternhunter/inference — Azure OpenAI provider.
 *
 * Behaviorally equivalent: legacy `createChatClient()` branch where
 * `useAzureOpenai === true`. Supports both key-based and keyless
 * (Azure AD bearer token) authentication.
 *
 * For the keyless path, the legacy code dynamically imported
 * `@azure/identity`'s `DefaultAzureCredential`. We do the same here, but only
 * when running in Node (the extension uses key-based auth).
 */

import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import { AzureOpenAI, type OpenAI } from 'openai';
import type {
  InferenceProvider,
  ProviderChatRequest,
  ProviderChatResponse,
} from './provider.js';
import { toOpenAIMessages } from './openai-provider.js';

/**
 * Azure-specific config keys (read from DPHModelConfig.extraConfig).
 */
interface AzureExtraConfig {
  readonly azureOpenaiEndpoint?: string;
  readonly azureOpenaiKey?: string;
  readonly azureOpenaiApiVersion?: string;
  readonly azureOpenaiDeployment?: string;
  readonly azureOpenaiScope?: string;
}

function readAzureExtra(modelConfig: DPHModelConfig): AzureExtraConfig {
  const extra = (modelConfig.extraConfig ?? {}) as Record<string, unknown>;
  return {
    azureOpenaiEndpoint: extra.azureOpenaiEndpoint as string | undefined,
    azureOpenaiKey: extra.azureOpenaiKey as string | undefined,
    azureOpenaiApiVersion: extra.azureOpenaiApiVersion as string | undefined,
    azureOpenaiDeployment: extra.azureOpenaiDeployment as string | undefined,
    azureOpenaiScope: extra.azureOpenaiScope as string | undefined,
  };
}

/**
 * Create the Azure OpenAI provider.
 *
 * - If `azureOpenaiScope` is set (keyless path), dynamically import
 *   `@azure/identity` for the bearer token provider. Only works in Node.
 * - Otherwise (key-based path), use `apiKey` from extraConfig.
 */
export async function createAzureProvider(modelConfig: DPHModelConfig): Promise<InferenceProvider> {
  const cfg = readAzureExtra(modelConfig);
  const endpoint = cfg.azureOpenaiEndpoint;
  const apiVersion = cfg.azureOpenaiApiVersion;
  const deployment = cfg.azureOpenaiDeployment;
  if (!endpoint || !apiVersion || !deployment) {
    throw new Error(
      'Azure provider requires extraConfig.azureOpenaiEndpoint, azureOpenaiApiVersion, and azureOpenaiDeployment',
    );
  }

  let client: OpenAI;
  if (cfg.azureOpenaiScope) {
    if (typeof window !== 'undefined') {
      throw new Error('Azure OpenAI keyless (bearer token) authentication is not supported in the browser');
    }
    const { DefaultAzureCredential, getBearerTokenProvider } = await import('@azure/identity');
    const credential = new DefaultAzureCredential();
    const tokenProvider = getBearerTokenProvider(credential, cfg.azureOpenaiScope);
    client = new AzureOpenAI({
      azureADTokenProvider: tokenProvider,
      endpoint,
      apiVersion,
      deployment,
    });
  } else {
    const apiKey = cfg.azureOpenaiKey;
    if (!apiKey) {
      throw new Error(
        'Azure provider requires either extraConfig.azureOpenaiScope (keyless) or extraConfig.azureOpenaiKey',
      );
    }
    client = new AzureOpenAI({
      apiKey,
      endpoint,
      apiVersion,
      deployment,
      dangerouslyAllowBrowser: true,
    });
  }

  return {
    name: 'azure',
    async chat(request: ProviderChatRequest): Promise<ProviderChatResponse> {
      const cfg = request.modelConfig;
      const messages = toOpenAIMessages(request.messages);
      const temperature = cfg.vlMode === 'vlm-ui-tars' ? 0.0 : cfg.temperature;
      const maxTokens = cfg.maxTokens;

      const start = Date.now();
      const result = await client.chat.completions.create({
        model: deployment, // Azure uses deployment name, not model name
        messages,
        temperature,
        max_tokens: maxTokens,
      });

      const latencyMs = Date.now() - start;
      const choice = result.choices?.[0];
      const content = choice?.message?.content ?? '';
      if (!content.trim()) {
        const reason = choice?.finish_reason ?? 'unknown';
        throw new Error(
          `Model "${cfg.modelName}" returned an empty response (finish_reason=${reason})${
            reason === 'length' ? ' — increase max tokens (DPH_MAX_TOKENS)' : ''
          }`,
        );
      }

      return {
        content,
        usage: result.usage
          ? {
              promptTokens: result.usage.prompt_tokens ?? 0,
              completionTokens: result.usage.completion_tokens ?? 0,
              totalTokens: result.usage.total_tokens ?? 0,
            }
          : undefined,
        modelName: cfg.modelName,
        latencyMs,
      };
    },
  };
}
