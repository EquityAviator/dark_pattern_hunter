/**
 * @darkpatternhunter/configuration — Model and provider configuration.
 *
 * Migration target: replaces the inherited per-intent model config in
 * `packages/shared/src/env/model-config-manager.ts` and
 * `packages/shared/src/env/decide-model-config.ts`.
 *
 * Behavioral change vs legacy:
 *   - Legacy supported 4 intents (VQA, planning, grounding, default) — only
 *     relevant for the Midscene agent which DPH doesn't use.
 *   - DPH-native supports 3 intents (detection, verification, observation) —
 *     aligned with the actual DPH detection pipeline.
 */

import { getEnvValue } from './env-vars.js';

/**
 * The set of supported AI providers.
 */
export type AIProvider =
  | 'openai'
  | 'openrouter'
  | 'anthropic'
  | 'azure'
  | 'gemini'
  | 'qwen'
  | 'lmstudio'
  | 'ui-tars'
  | 'vllm';

/**
 * The set of supported VL modes (controls bbox parsing).
 */
export type VLMode = 'qwen-vl' | 'qwen3-vl' | 'doubao-vision' | 'gemini' | 'vlm-ui-tars';

/**
 * A DPH model configuration — for a specific intent (detection / verification / observation).
 */
export interface DPHModelConfig {
  /** Provider to use. */
  readonly provider: AIProvider;
  /** Model name (e.g., 'gpt-4o'). */
  readonly modelName: string;
  /** Base URL for OpenAI-compatible endpoint. */
  readonly baseUrl?: string;
  /** API key. */
  readonly apiKey?: string;
  /** VL mode (controls bbox parsing). */
  readonly vlMode?: VLMode;
  /** Max tokens per call. */
  readonly maxTokens: number;
  /** Temperature (0.0 for UI-TARS, 0.1 otherwise). */
  readonly temperature: number;
  /** Extra config (proxy, headers, etc.). */
  readonly extraConfig?: Record<string, unknown>;
  /** Whether the model supports image input. */
  readonly supportsImages: boolean;
}

/**
 * The three DPH-native model intents.
 *
 * - `detection`    — primary VLM call for dark pattern detection
 * - `verification` — optional second-pass verification (can use a different model)
 * - `observation`  — used by observation layer for element description (rare)
 */
export type DPHModelIntent = 'detection' | 'verification' | 'observation';

/**
 * Resolve a model configuration for a given intent.
 *
 * Behaviorally equivalent: legacy `ModelConfigManager.getModelConfig(intent)`
 * but with DPH-native intent names and no Midscene-specific concepts.
 */
export function resolveModelConfig(intent: DPHModelIntent = 'detection'): DPHModelConfig {
  const provider = (getEnvValue('DPH_AI_PROVIDER') || 'openai') as AIProvider;
  const defaultModel = getEnvValue('DPH_DETECTION_MODEL') || 'gpt-4o';
  const verificationModel = getEnvValue('DPH_VERIFICATION_MODEL') || defaultModel;
  const observationModel = getEnvValue('DPH_OBSERVATION_MODEL') || defaultModel;

  const modelByIntent: Record<DPHModelIntent, string> = {
    detection: defaultModel,
    verification: verificationModel,
    observation: observationModel,
  };

  const baseUrl = getEnvValue('DPH_AI_BASE_URL');
  const apiKey = getEnvValue('DPH_AI_API_KEY');
  const vlModeRaw = getEnvValue('DPH_VL_MODE');
  const maxTokens = Number(getEnvValue('DPH_MAX_TOKENS') || '2048');
  const extraConfigRaw = getEnvValue('DPH_AI_EXTRA_CONFIG');

  const vlMode = vlModeRaw ? (vlModeRaw as VLMode) : undefined;
  const temperature = vlMode === 'vlm-ui-tars' ? 0.0 : 0.1;
  const supportsImages = vlMode !== undefined;

  const extraConfig = extraConfigRaw ? safeParseJSON(extraConfigRaw) : undefined;

  return {
    provider,
    modelName: modelByIntent[intent],
    baseUrl,
    apiKey,
    vlMode,
    maxTokens: Number.isFinite(maxTokens) ? maxTokens : 2048,
    temperature,
    extraConfig,
    supportsImages,
  };
}

/**
 * Provider-specific defaults (base URL, headers, etc.).
 *
 * Behaviorally equivalent: legacy provider-specific config in
 * `apps/chrome-extension/src/utils/aiConfig.ts`.
 */
export const PROVIDER_DEFAULTS: Readonly<Record<AIProvider, {
  baseUrl?: string;
  headers?: Record<string, string>;
  rateLimitDelayMs: number;
  dangerouslyAllowBrowser: boolean;
}>> = Object.freeze({
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    rateLimitDelayMs: 500,
    dangerouslyAllowBrowser: true,
  },
  openrouter: {
    baseUrl: 'https://openrouter.ai/api/v1',
    headers: {
      'HTTP-Referer': 'chrome-extension://dark-pattern-hunter',
      'X-Title': 'Dark Pattern Hunter',
    },
    rateLimitDelayMs: 500, // 3000 for :free models — overridden in rate limiter
    dangerouslyAllowBrowser: true,
  },
  anthropic: {
    baseUrl: 'https://api.anthropic.com',
    rateLimitDelayMs: 1000,
    dangerouslyAllowBrowser: true,
  },
  azure: {
    rateLimitDelayMs: 500,
    dangerouslyAllowBrowser: true,
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    rateLimitDelayMs: 500,
    dangerouslyAllowBrowser: true,
  },
  qwen: {
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    rateLimitDelayMs: 500,
    dangerouslyAllowBrowser: true,
  },
  lmstudio: {
    baseUrl: 'http://localhost:1234/v1',
    rateLimitDelayMs: 300,
    dangerouslyAllowBrowser: true,
  },
  'ui-tars': {
    baseUrl: 'http://localhost:8000/v1',
    rateLimitDelayMs: 300,
    dangerouslyAllowBrowser: true,
  },
  vllm: {
    baseUrl: 'http://localhost:8000/v1',
    rateLimitDelayMs: 300,
    dangerouslyAllowBrowser: true,
  },
});

function safeParseJSON(s: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(s) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}
