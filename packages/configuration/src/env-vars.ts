/**
 * @darkpatternhunter/configuration — DPH-native environment variable definitions.
 *
 * Migration target: replaces the ~150 inherited env vars in
 * `packages/shared/src/env/types.ts`, which mix DPH-specific and
 * Midscene-generic configuration under the `DPH_*` and `MIDSCENE_*` prefixes.
 *
 * Design:
 *   - DPH-native env vars use the `DPH_` prefix and are documented here.
 *   - Legacy `MIDSCENE_*` env vars are read by `LEGACY_COMPAT_MAP` for backward
 *     compatibility, but are not the primary configuration surface.
 *   - The compat layer is opt-in: only consumers that explicitly call
 *     `getLegacyCompatValue()` will see legacy vars.
 */

/**
 * The set of DPH-native environment variable names.
 *
 * Each name maps to a specific Dark Pattern Hunter configuration knob.
 * No generic UI-automation concepts leak into this set.
 */
export const DPH_ENV_VARS = {
  // === AI Provider Selection ===
  /** Which AI provider to use: 'openai' | 'openrouter' | 'anthropic' | 'azure' | 'gemini' | 'qwen' | 'lmstudio' | 'ui-tars' | 'vllm' */
  AI_PROVIDER: 'DPH_AI_PROVIDER',
  /** Detection model name (e.g., 'gpt-4o', 'qwen-vl-plus', 'ui-tars-1.5-7b') */
  DETECTION_MODEL: 'DPH_DETECTION_MODEL',
  /** Optional: separate model for verification pass */
  VERIFICATION_MODEL: 'DPH_VERIFICATION_MODEL',
  /** Optional: separate model for observation (rarely needed) */
  OBSERVATION_MODEL: 'DPH_OBSERVATION_MODEL',
  /** Base URL for the OpenAI-compatible endpoint (defaults: OpenAI / OpenRouter / vLLM / LM Studio) */
  AI_BASE_URL: 'DPH_AI_BASE_URL',
  /** API key for the provider */
  AI_API_KEY: 'DPH_AI_API_KEY',
  /** Optional: extra config JSON for the provider (proxy, headers, etc.) */
  AI_EXTRA_CONFIG: 'DPH_AI_EXTRA_CONFIG',

  // === VLM Mode (bbox format) ===
  /**
   * Vision-language mode: 'qwen-vl' | 'qwen3-vl' | 'doubao-vision' | 'gemini' | 'vlm-ui-tars' | undefined
   * Controls how VLM bboxes are parsed.
   */
  VL_MODE: 'DPH_VL_MODE',

  // === Azure OpenAI ===
  AZURE_OPENAI_KEY: 'DPH_AZURE_OPENAI_KEY',
  AZURE_OPENAI_ENDPOINT: 'DPH_AZURE_OPENAI_ENDPOINT',
  AZURE_OPENAI_DEPLOYMENT: 'DPH_AZURE_OPENAI_DEPLOYMENT',
  AZURE_OPENAI_API_VERSION: 'DPH_AZURE_OPENAI_API_VERSION',

  // === Anthropic ===
  ANTHROPIC_API_KEY: 'DPH_ANTHROPIC_API_KEY',

  // === Scan Limits ===
  /** Max viewport screenshots per scan (default 6) */
  SCAN_MAX_VIEWPORTS: 'DPH_SCAN_MAX_VIEWPORTS',
  /** Max interactions per scan (default 5) */
  SCAN_MAX_INTERACTIONS: 'DPH_SCAN_MAX_INTERACTIONS',
  /** Replan cycle limit (default 10) */
  SCAN_REPLAN_LIMIT: 'DPH_SCAN_REPLAN_LIMIT',
  /** Target viewport width (default 1280) */
  SCAN_VIEWPORT_WIDTH: 'DPH_SCAN_VIEWPORT_WIDTH',
  /** Temporal observer dwell time in ms (default 4000) */
  SCAN_TEMPORAL_DWELL_MS: 'DPH_SCAN_TEMPORAL_DWELL_MS',

  // === Prompt / Taxonomy ===
  /** Prompt version (for cache invalidation) */
  PROMPT_VERSION: 'DPH_PROMPT_VERSION',
  /** Taxonomy version (for cache invalidation) */
  TAXONOMY_VERSION: 'DPH_TAXONOMY_VERSION',
  /** Preferred output language for the VLM */
  PREFERRED_LANGUAGE: 'DPH_PREFERRED_LANGUAGE',

  // === Confidence Thresholds ===
  /** Minimum confidence for auto-labels (default 0.5) */
  CONFIDENCE_THRESHOLD_AUTO: 'DPH_CONFIDENCE_THRESHOLD_AUTO',
  /** Minimum confidence for Live Guard (default 0.7) */
  CONFIDENCE_THRESHOLD_LIVE_GUARD: 'DPH_CONFIDENCE_THRESHOLD_LIVE_GUARD',
  /** Minimum confidence for dataset collection (default 0.7) */
  CONFIDENCE_THRESHOLD_DATASET: 'DPH_CONFIDENCE_THRESHOLD_DATASET',

  // === Rate Limiting ===
  /** Delay between calls in ms (default: 1000 paid, 3000 free) */
  RATE_LIMIT_DELAY_MS: 'DPH_RATE_LIMIT_DELAY_MS',
  /** Max retries on 429 (default 3) */
  RATE_LIMIT_MAX_RETRIES: 'DPH_RATE_LIMIT_MAX_RETRIES',

  // === Token Budget ===
  /** Max tokens per VLM call (default 4096 — reasoning models spend part of it on thinking) */
  MAX_TOKENS: 'DPH_MAX_TOKENS',

  // === Caching ===
  /** Enable detection cache (default 'true') */
  CACHE_ENABLED: 'DPH_CACHE_ENABLED',
  /** Cache directory (default: .dph/cache) */
  RUNTIME_DIR: 'DPH_RUNTIME_DIR',

  // === Debug ===
  /** Enable debug logging (default 'false') */
  DEBUG: 'DPH_DEBUG',
  /** Enable AI call logging (default 'false') */
  DEBUG_AI_CALL: 'DPH_DEBUG_AI_CALL',
  /** Enable AI response logging (default 'false') */
  DEBUG_AI_RESPONSE: 'DPH_DEBUG_AI_RESPONSE',
  /** Enable LangSmith tracing (default 'false') */
  LANGSMITH_DEBUG: 'DPH_LANGSMITH_DEBUG',

  // === Supabase ===
  SUPABASE_URL: 'REACT_APP_SUPABASE_URL',
  SUPABASE_ANON_KEY: 'REACT_APP_SUPABASE_PUBLISHABLE_DEFAULT_KEY',
  SUPABASE_EMAIL_REDIRECT_URL: 'REACT_APP_SUPABASE_EMAIL_REDIRECT_URL',
  ENABLE_DATASET_CLOUD_SYNC: 'REACT_APP_ENABLE_DATASET_CLOUD_SYNC',

  // === Feature Flag ===
  /** Use the new DPH-native stack (vs legacy Midscene fork) — 'true' or 'false'.
   *  The extension and scripts now run exclusively on the DPH-native stack;
   *  this flag defaults to 'true' and only remains as an escape hatch. */
  USE_NEW_STACK: 'DPH_USE_NEW_STACK',
} as const;

/**
 * Mapping of legacy `MIDSCENE_*` / `OPENAI_*` env var names → DPH-native names.
 *
 * Used by the compat layer to read legacy configuration.
 * When a legacy var is set, its value is exposed via the DPH-native name
 * (but a deprecation warning is emitted in debug mode).
 */
export const LEGACY_COMPAT_MAP: Readonly<Record<string, string>> = Object.freeze({
  // Legacy OpenAI vars
  OPENAI_API_KEY: DPH_ENV_VARS.AI_API_KEY,
  OPENAI_BASE_URL: DPH_ENV_VARS.AI_BASE_URL,
  MIDSCENE_MODEL_NAME: DPH_ENV_VARS.DETECTION_MODEL,

  // Legacy Midscene DPH vars (the old "DPH_" prefix was a Midscene-rename, not DPH-native)
  DPH_MODEL_NAME: DPH_ENV_VARS.DETECTION_MODEL,
  DPH_OPENAI_API_KEY: DPH_ENV_VARS.AI_API_KEY,
  DPH_OPENAI_BASE_URL: DPH_ENV_VARS.AI_BASE_URL,
  DPH_USE_VLM_UI_TARS: DPH_ENV_VARS.VL_MODE, // Legacy boolean → 'vlm-ui-tars' mode
  DPH_VL_MODE: DPH_ENV_VARS.VL_MODE,
  DPH_PREFERRED_LANGUAGE: DPH_ENV_VARS.PREFERRED_LANGUAGE,
  DPH_REPLANNING_CYCLE_LIMIT: DPH_ENV_VARS.SCAN_REPLAN_LIMIT,
  DPH_VQA_MODEL_NAME: DPH_ENV_VARS.DETECTION_MODEL,
  DPH_PLANNING_MODEL_NAME: DPH_ENV_VARS.DETECTION_MODEL,
  DPH_GROUNDING_MODEL_NAME: DPH_ENV_VARS.OBSERVATION_MODEL,

  // Legacy debug vars
  MIDSCENE_DEBUG_AI_PROFILE: DPH_ENV_VARS.DEBUG_AI_CALL,
  MIDSCENE_DEBUG_AI_RESPONSE: DPH_ENV_VARS.DEBUG_AI_RESPONSE,
  MIDSCENE_LANGSMITH_DEBUG: DPH_ENV_VARS.LANGSMITH_DEBUG,
  MIDSCENE_RUN_DIR: DPH_ENV_VARS.RUNTIME_DIR,

  // Legacy cache vars
  DPH_CACHE: DPH_ENV_VARS.CACHE_ENABLED,
  DPH_CACHE_MAX_FILENAME_LENGTH: 'DPH_CACHE_MAX_FILENAME_LENGTH', // No DPH-native equivalent yet
  OPENAI_MAX_TOKENS: DPH_ENV_VARS.MAX_TOKENS,

  // Legacy Supabase vars (no migration needed — already DPH-native names)
  SUPABASE_URL: DPH_ENV_VARS.SUPABASE_URL,
  SUPABASE_ANON_KEY: DPH_ENV_VARS.SUPABASE_ANON_KEY,
});

/**
 * Default values for DPH env vars.
 */
export const DPH_ENV_DEFAULTS: Readonly<Record<string, string>> = Object.freeze({
  [DPH_ENV_VARS.AI_PROVIDER]: 'openai',
  [DPH_ENV_VARS.DETECTION_MODEL]: 'gpt-4o',
  [DPH_ENV_VARS.SCAN_MAX_VIEWPORTS]: '6',
  [DPH_ENV_VARS.SCAN_MAX_INTERACTIONS]: '5',
  [DPH_ENV_VARS.SCAN_REPLAN_LIMIT]: '10',
  [DPH_ENV_VARS.SCAN_VIEWPORT_WIDTH]: '1280',
  [DPH_ENV_VARS.SCAN_TEMPORAL_DWELL_MS]: '4000',
  [DPH_ENV_VARS.PROMPT_VERSION]: '2.0.0',
  [DPH_ENV_VARS.PREFERRED_LANGUAGE]: 'English',
  [DPH_ENV_VARS.CONFIDENCE_THRESHOLD_AUTO]: '0.5',
  [DPH_ENV_VARS.CONFIDENCE_THRESHOLD_LIVE_GUARD]: '0.7',
  [DPH_ENV_VARS.CONFIDENCE_THRESHOLD_DATASET]: '0.7',
  [DPH_ENV_VARS.RATE_LIMIT_DELAY_MS]: '1000',
  [DPH_ENV_VARS.RATE_LIMIT_MAX_RETRIES]: '3',
  [DPH_ENV_VARS.MAX_TOKENS]: '4096',
  [DPH_ENV_VARS.CACHE_ENABLED]: 'true',
  [DPH_ENV_VARS.RUNTIME_DIR]: '.dph',
  [DPH_ENV_VARS.DEBUG]: 'false',
  [DPH_ENV_VARS.DEBUG_AI_CALL]: 'false',
  [DPH_ENV_VARS.DEBUG_AI_RESPONSE]: 'false',
  [DPH_ENV_VARS.LANGSMITH_DEBUG]: 'false',
  [DPH_ENV_VARS.USE_NEW_STACK]: 'true',
});

/**
 * Get a DPH env var value, falling back to legacy compat, then to defaults.
 *
 * Resolution order:
 *   1. `process.env[DPH_NATIVE_NAME]`
 *   2. `process.env[LEGACY_NAME]` (via LEGACY_COMPAT_MAP reverse lookup)
 *   3. `DPH_ENV_DEFAULTS[DPH_NATIVE_NAME]`
 *   4. `undefined`
 */
export function getEnvValue(dphNativeName: string): string | undefined {
  // 1. DPH-native
  const nativeValue = process.env[dphNativeName];
  if (nativeValue !== undefined && nativeValue !== '') {
    return nativeValue;
  }

  // 2. Legacy compat (reverse lookup: find legacy names mapping to this DPH name)
  for (const [legacyName, dphName] of Object.entries(LEGACY_COMPAT_MAP)) {
    if (dphName === dphNativeName) {
      const legacyValue = process.env[legacyName];
      if (legacyValue !== undefined && legacyValue !== '') {
        return legacyValue;
      }
    }
  }

  // 3. Defaults
  return DPH_ENV_DEFAULTS[dphNativeName];
}

/**
 * Get a DPH env var as a number.
 */
export function getEnvNumber(dphNativeName: string, fallback: number): number {
  const value = getEnvValue(dphNativeName);
  if (value === undefined) return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

/**
 * Get a DPH env var as a boolean.
 */
export function getEnvBoolean(dphNativeName: string, fallback: boolean): boolean {
  const value = getEnvValue(dphNativeName);
  if (value === undefined) return fallback;
  return value === 'true' || value === '1' || value === 'yes';
}
