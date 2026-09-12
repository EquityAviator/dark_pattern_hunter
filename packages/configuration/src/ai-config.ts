/**
 * @darkpatternhunter/configuration — chrome.storage-backed AI config.
 *
 * Migration target: replaces `apps/chrome-extension/src/utils/aiConfig.ts`.
 *
 * Behavioral parity:
 *   - Same 3 providers (openai, openrouter, local/lmstudio).
 *   - Same chrome.storage.local persistence.
 *   - Same `getActiveModelConfig()` shape, but returns DPHModelConfig.
 *   - Same OpenRouter `:free` rate-limit (3s) vs paid (500ms).
 *   - Same `dangerouslyAllowBrowser: true` for local/openrouter.
 *
 * Improvements:
 *   - Removes the invalid `google/gemma-4-31b-it:free` default (was never a real model).
 *   - Uses DPHModelConfig from @darkpatternhunter/configuration instead of legacy shape.
 *   - Consolidates provider defaults into PROVIDER_DEFAULTS.
 */

import type { DPHModelConfig, AIProvider, VLMode } from './model-config.js';
import { PROVIDER_DEFAULTS } from './model-config.js';

/**
 * The 6 preset `:free` OpenRouter models offered in the settings UI.
 *
 * NOTE: The legacy code defaulted to `google/gemma-4-31b-it:free` which does
 * not exist on OpenRouter. The new default is `google/gemma-3-27b-it:free`.
 */
export const OPENROUTER_FREE_MODELS = [
  'google/gemma-3-27b-it:free',
  'qwen/qwen-2.5-72b-instruct:free',
  'meta-llama/llama-3.2-11b-vision-instruct:free',
  'anthropic/claude-3.5-sonnet:free',
  'openai/gpt-4o-mini:free',
  'mistralai/mistral-7b-instruct:free',
] as const;

/**
 * User-configurable AI settings (stored in chrome.storage.local).
 */
export interface DPHAIConfig {
  /** Active provider. */
  readonly provider: AIProvider;
  /** API key (openai / openrouter / anthropic). */
  readonly apiKey?: string;
  /** Model name. */
  readonly modelName: string;
  /** VL mode (controls bbox parsing). */
  readonly vlMode?: VLMode;
  /** Local server host (for lmstudio / ui-tars / vllm). */
  readonly localHost?: string;
  /** OpenRouter model (when provider is 'openrouter'). */
  readonly openrouterModel?: string;
  /** Whether the user has explicitly disabled image support. */
  readonly disableImages?: boolean;
}

export const AI_STORAGE_KEYS = {
  PROVIDER: 'dph-ai-provider',
  API_KEY: 'dph-ai-api-key',
  MODEL_NAME: 'dph-ai-model-name',
  VL_MODE: 'dph-ai-vl-mode',
  LOCAL_HOST: 'dph-ai-local-host',
  OPENROUTER_MODEL: 'dph-ai-openrouter-model',
  DISABLE_IMAGES: 'dph-ai-disable-images',
} as const;

const DEFAULT_CONFIG: DPHAIConfig = {
  provider: 'openai',
  modelName: 'gpt-4o',
};

/**
 * Read the AI config from chrome.storage.local.
 *
 * Behaviorally equivalent: legacy `getAIConfig()` in aiConfig.ts.
 */
export async function getAIConfig(): Promise<DPHAIConfig> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return DEFAULT_CONFIG;
  }
  return new Promise((resolve) => {
    chrome.storage.local.get(Object.values(AI_STORAGE_KEYS), (items) => {
      resolve({
        provider: (items[AI_STORAGE_KEYS.PROVIDER] as AIProvider) || 'openai',
        apiKey: items[AI_STORAGE_KEYS.API_KEY] as string | undefined,
        modelName: items[AI_STORAGE_KEYS.MODEL_NAME] as string || 'gpt-4o',
        vlMode: items[AI_STORAGE_KEYS.VL_MODE] as VLMode | undefined,
        localHost: items[AI_STORAGE_KEYS.LOCAL_HOST] as string | undefined,
        openrouterModel: items[AI_STORAGE_KEYS.OPENROUTER_MODEL] as string | undefined,
        disableImages: items[AI_STORAGE_KEYS.DISABLE_IMAGES] as boolean | undefined,
      });
    });
  });
}

/**
 * Save AI config to chrome.storage.local.
 */
export async function saveAIConfig(updates: Partial<DPHAIConfig>): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  const items: Record<string, unknown> = {};
  if (updates.provider !== undefined) items[AI_STORAGE_KEYS.PROVIDER] = updates.provider;
  if (updates.apiKey !== undefined) items[AI_STORAGE_KEYS.API_KEY] = updates.apiKey;
  if (updates.modelName !== undefined) items[AI_STORAGE_KEYS.MODEL_NAME] = updates.modelName;
  if (updates.vlMode !== undefined) items[AI_STORAGE_KEYS.VL_MODE] = updates.vlMode;
  if (updates.localHost !== undefined) items[AI_STORAGE_KEYS.LOCAL_HOST] = updates.localHost;
  if (updates.openrouterModel !== undefined) items[AI_STORAGE_KEYS.OPENROUTER_MODEL] = updates.openrouterModel;
  if (updates.disableImages !== undefined) items[AI_STORAGE_KEYS.DISABLE_IMAGES] = updates.disableImages;
  await chrome.storage.local.set(items);
}

/**
 * Get the active model configuration, ready to pass to DetectionInferenceService.
 *
 * Behaviorally equivalent: legacy `getActiveModelConfig()` in aiConfig.ts, but
 * returns a DPHModelConfig.
 */
export async function getActiveModelConfig(): Promise<DPHModelConfig> {
  const config = await getAIConfig();
  return aiConfigToModelConfig(config);
}

/**
 * Convert a user-facing DPHAIConfig to a runtime DPHModelConfig.
 */
export function aiConfigToModelConfig(config: DPHAIConfig): DPHModelConfig {
  const defaults = PROVIDER_DEFAULTS[config.provider];
  // Local OpenAI-compatible servers (LM Studio / vLLM / UI-TARS) serve the
  // chat API under `/v1`. The Settings UI stores a bare `host:port`, so the
  // suffix must be appended here — otherwise the SDK POSTs to
  // `/chat/completions`, which LM Studio rejects ("Unexpected endpoint").
  const LOCAL_OPENAI_COMPATIBLE = new Set(['lmstudio', 'ui-tars', 'vllm']);
  const baseUrl =
    config.localHost && LOCAL_OPENAI_COMPATIBLE.has(config.provider)
      ? /\/v\d+$/.test(config.localHost.replace(/\/+$/, ''))
        ? config.localHost.replace(/\/+$/, '')
        : `${config.localHost.replace(/\/+$/, '')}/v1`
      : defaults.baseUrl;
  const apiKey = config.apiKey || (config.provider === 'ui-tars' || config.provider === 'vllm' ? 'not-needed' : undefined);
  const modelName =
    config.provider === 'openrouter'
      ? (config.openrouterModel || OPENROUTER_FREE_MODELS[0])
      : config.modelName;

  const isFreeModel = config.provider === 'openrouter' && modelName.endsWith(':free');
  const rateLimitDelayMs = isFreeModel ? 3000 : defaults.rateLimitDelayMs;

  // Image support is only disabled explicitly by the user (e.g. a text-only
  // model like a plain 7B instruct served by LM Studio). vlMode is about bbox
  // parsing, not capability — gpt-4o/claude support images without a vlMode.
  const supportsImages = !config.disableImages;

  // Reasoning models served locally (LM Studio etc.) spend part of the
  // budget on chain-of-thought before the JSON answer — give them headroom.
  const isLocalServer = ['lmstudio', 'ui-tars', 'vllm'].includes(config.provider);
  const maxTokens = isLocalServer ? 8192 : 4096;

  return {
    provider: config.provider,
    modelName,
    baseUrl,
    apiKey,
    vlMode: config.vlMode,
    maxTokens,
    temperature: config.vlMode === 'vlm-ui-tars' ? 0.0 : 0.1,
    extraConfig: {
      ...(defaults.headers ? { headers: defaults.headers } : {}),
      dangerouslyAllowBrowser: defaults.dangerouslyAllowBrowser,
      rateLimitDelayMs,
    },
    supportsImages,
  };
}

/**
 * Compute the rate-limit delay (ms) for the active provider.
 *
 * Behaviorally equivalent: legacy `getRateLimitDelay()` in aiConfig.ts.
 */
export async function getRateLimitDelay(): Promise<number> {
  const config = await getAIConfig();
  const defaults = PROVIDER_DEFAULTS[config.provider];
  const isFreeModel = config.provider === 'openrouter' && (config.openrouterModel || '').endsWith(':free');
  return isFreeModel ? 3000 : defaults.rateLimitDelayMs;
}

/**
 * Probe whether the local server (LM Studio / UI-TARS / vLLM) is reachable.
 *
 * Behaviorally equivalent: legacy `isLocalServerReachable()` in aiConfig.ts.
 */
export async function isLocalServerReachable(host?: string): Promise<boolean> {
  const baseUrl = host || 'http://localhost:1234';
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(`${baseUrl}/v1/models`, { signal: controller.signal });
    clearTimeout(timeoutId);
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Migrate legacy chrome.storage keys to the new DPH-native keys.
 *
 * This runs once on extension startup to migrate existing users.
 */
export async function migrateLegacyAIConfig(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;

  return new Promise((resolve) => {
    chrome.storage.local.get(
      ['dphProvider', 'dphApiKey', 'dphModelName', 'dphVlMode', 'dphLocalHost', 'dphOpenrouterModel'],
      (legacy) => {
        const hasLegacy = Object.keys(legacy).some((k) => legacy[k] !== undefined);
        if (!hasLegacy) {
          resolve();
          return;
        }
        const updates: Record<string, unknown> = {};
        if (legacy.dphProvider !== undefined) updates[AI_STORAGE_KEYS.PROVIDER] = legacy.dphProvider;
        if (legacy.dphApiKey !== undefined) updates[AI_STORAGE_KEYS.API_KEY] = legacy.dphApiKey;
        if (legacy.dphModelName !== undefined) updates[AI_STORAGE_KEYS.MODEL_NAME] = legacy.dphModelName;
        if (legacy.dphVlMode !== undefined) updates[AI_STORAGE_KEYS.VL_MODE] = legacy.dphVlMode;
        if (legacy.dphLocalHost !== undefined) updates[AI_STORAGE_KEYS.LOCAL_HOST] = legacy.dphLocalHost;
        if (legacy.dphOpenrouterModel !== undefined) updates[AI_STORAGE_KEYS.OPENROUTER_MODEL] = legacy.dphOpenrouterModel;
        chrome.storage.local.set(updates, () => {
          chrome.storage.local.remove(
            ['dphProvider', 'dphApiKey', 'dphModelName', 'dphVlMode', 'dphLocalHost', 'dphOpenrouterModel'],
            () => resolve(),
          );
        });
      },
    );
  });
}
