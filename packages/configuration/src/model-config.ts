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
import { type DiscoveryKind, type ProviderProtocol, getProviderSpec, normalizeBaseUrl } from './providers.js';

/**
 * A provider id from the registry (`providers.ts`) or a user-defined one.
 * `azure` is accepted for env-configured (CLI) use with the Azure client.
 */
export type AIProvider = string;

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
  /** Wire protocol (defaults to OpenAI chat completions). */
  readonly protocol?: ProviderProtocol | 'azure';
  /** Local server (no key needed, longer budgets, thinking kept on). */
  readonly isLocal?: boolean;
  /** How to list models / read context length for this provider. */
  readonly discovery?: DiscoveryKind;
  /** Context window in tokens, when known. */
  readonly contextTokens?: number;
  /** Tool / function calling support, when known. */
  readonly supportsTools?: boolean;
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

  // Registry data for the env-selected provider (CLI / Node use).
  const spec = getProviderSpec(provider);
  return {
    provider,
    protocol: provider === 'azure' ? 'azure' : spec?.protocol ?? 'openai',
    isLocal: spec?.kind === 'local',
    discovery: spec?.discovery,
    modelName: modelByIntent[intent],
    baseUrl: spec ? normalizeBaseUrl(spec, baseUrl || spec.baseUrl) : baseUrl,
    apiKey,
    vlMode,
    maxTokens: Number.isFinite(maxTokens) ? maxTokens : 2048,
    temperature,
    extraConfig,
    supportsImages,
  };
}

function safeParseJSON(s: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(s) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

/** Local server model? Uses the resolved flag, else the registry (env / test configs). */
export function isLocalModel(model: Pick<DPHModelConfig, 'provider' | 'isLocal'>): boolean {
  return model.isLocal ?? getProviderSpec(model.provider)?.kind === 'local';
}
