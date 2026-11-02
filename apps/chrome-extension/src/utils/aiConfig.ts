/**
 * Global AI Configuration Module — DPH-native bridge.
 *
 * Replaces the legacy Midscene-era aiConfig util. This file keeps the
 * settings-UI-facing shape (`AIConfig` with openaiApiKey / localAiEnabled /
 * selectedModel …) but persists everything through
 * `@darkpatternhunter/configuration` under the canonical `dph-ai-*`
 * chrome.storage keys — one source of truth for the whole extension.
 *
 * Migration (runs once, lazily, before the first read):
 *   1. `dphProvider` / `dphApiKey` / … (camelCase DPH keys)  → configuration.migrateLegacyAIConfig()
 *   2. `aiProvider` / `openaiApiKey` / `localAiEnabled` / …  (legacy UI keys) → mapped here
 */

import {
  type DPHAIConfig,
  AI_STORAGE_KEYS as DPH_AI_STORAGE_KEYS,
  OPENROUTER_FREE_MODELS,
  getAIConfig as getDPHAIConfig,
  saveAIConfig as saveDPHAIConfig,
  getActiveModelConfig as getDPHActiveModelConfig,
  getRateLimitDelay as getDPHRateLimitDelay,
  isLocalServerReachable as dphIsLocalServerReachable,
  migrateLegacyAIConfig,
  getDebug,
} from '@darkpatternhunter/configuration';
import type { DPHModelConfig } from '@darkpatternhunter/configuration';

const debug = getDebug('ai-config');

// ── Legacy UI storage keys (read-only now; used for one-time migration) ─────

export const AI_STORAGE_KEYS = {
  AI_PROVIDER: 'aiProvider',
  OPENAI_API_KEY: 'openaiApiKey',
  OPENROUTER_API_KEY: 'openrouterApiKey',
  OPENROUTER_MODEL: 'openrouterModel',
  LOCAL_AI_ENABLED: 'localAiEnabled',
  LOCAL_AI_HOST: 'localAiHost',
  SELECTED_MODEL: 'selectedModel',
} as const;

export const AI_DEFAULTS = {
  AI_PROVIDER: 'openai' as const,
  LOCAL_AI_HOST: 'http://localhost:1234',
  OPENROUTER_MODEL: OPENROUTER_FREE_MODELS[0] as string,
} as const;

export type AIProvider = 'openai' | 'local' | 'openrouter';

export interface AIConfig {
  provider: AIProvider;
  openaiApiKey?: string;
  openrouterApiKey?: string;
  openrouterModel?: string;
  localAiEnabled: boolean;
  localAiHost: string;
  selectedModel?: string;
}

// ── One-time lazy migration ──────────────────────────────────────────────────

let migrationPromise: Promise<void> | null = null;

function migrateOnce(): Promise<void> {
  if (!migrationPromise) {
    migrationPromise = (async () => {
      try {
        // 1. `dphProvider`-style keys → `dph-ai-*` (owned by configuration).
        await migrateLegacyAIConfig();
        if (typeof chrome === 'undefined' || !chrome.storage?.local) return;

        // 2. Legacy UI camelCase keys → `dph-ai-*`.
        const legacyKeys = Object.values(AI_STORAGE_KEYS);
        // "Already configured" = some dph-ai-* key is actually stored. (Reading
        // through getDPHAIConfig() can't tell: it fills in defaults such as
        // modelName 'gpt-4o', which made every legacy config look migrated
        // and caused the legacy keys to be deleted without being copied.)
        const dphKeys = Object.values(DPH_AI_STORAGE_KEYS);
        const storedDph = await chrome.storage.local.get(dphKeys);
        const alreadyConfigured = dphKeys.some((k) => storedDph[k] !== undefined);
        const old = await chrome.storage.local.get(legacyKeys);
        const hasOld = legacyKeys.some((k) => old[k] !== undefined);
        if (!hasOld) return;

        const provider: AIProvider =
          (old[AI_STORAGE_KEYS.AI_PROVIDER] as AIProvider) ||
          (old[AI_STORAGE_KEYS.LOCAL_AI_ENABLED] ? 'local' : 'openai');

        if (!alreadyConfigured) {
          const updates: Partial<DPHAIConfig> =
            provider === 'local'
              ? {
                  provider: 'lmstudio',
                  localHost:
                    (old[AI_STORAGE_KEYS.LOCAL_AI_HOST] as string) ||
                    AI_DEFAULTS.LOCAL_AI_HOST,
                  modelName:
                    (old[AI_STORAGE_KEYS.SELECTED_MODEL] as string) || 'local-model',
                }
              : provider === 'openrouter'
                ? {
                    provider: 'openrouter',
                    apiKey: old[AI_STORAGE_KEYS.OPENROUTER_API_KEY] as string,
                    openrouterModel:
                      (old[AI_STORAGE_KEYS.OPENROUTER_MODEL] as string) ||
                      AI_DEFAULTS.OPENROUTER_MODEL,
                  }
                : {
                    provider: 'openai',
                    apiKey: old[AI_STORAGE_KEYS.OPENAI_API_KEY] as string,
                    modelName: 'gpt-4o',
                  };
          await saveDPHAIConfig(updates);
          debug('Migrated legacy UI AI config to dph-ai-* keys');
        }
        await chrome.storage.local.remove(legacyKeys);
      } catch (e) {
        debug('AI config migration failed (non-fatal):', e);
      }
    })();
  }
  return migrationPromise;
}

// ── Mapping helpers ──────────────────────────────────────────────────────────

const LOCAL_PROVIDERS = new Set(['lmstudio', 'ui-tars', 'vllm', 'qwen']);

function toUIConfig(dph: DPHAIConfig): AIConfig {
  const isLocal = LOCAL_PROVIDERS.has(dph.provider);
  return {
    provider: isLocal ? 'local' : dph.provider === 'openrouter' ? 'openrouter' : 'openai',
    openaiApiKey: dph.provider === 'openai' ? dph.apiKey : undefined,
    openrouterApiKey: dph.provider === 'openrouter' ? dph.apiKey : undefined,
    openrouterModel: dph.openrouterModel || AI_DEFAULTS.OPENROUTER_MODEL,
    localAiEnabled: isLocal,
    localAiHost: dph.localHost || AI_DEFAULTS.LOCAL_AI_HOST,
    selectedModel: isLocal ? dph.modelName : undefined,
  };
}

function toDPHConfig(ui: AIConfig, current: DPHAIConfig): Partial<DPHAIConfig> {
  const base: Partial<DPHAIConfig> = {
    // Preserve advanced fields the UI shape doesn't model.
    vlMode: current.vlMode,
    disableImages: current.disableImages,
  };
  if (ui.provider === 'local') {
    return {
      ...base,
      provider: 'lmstudio',
      localHost: ui.localAiHost || AI_DEFAULTS.LOCAL_AI_HOST,
      modelName: ui.selectedModel || current.modelName || 'local-model',
    };
  }
  if (ui.provider === 'openrouter') {
    return {
      ...base,
      provider: 'openrouter',
      apiKey: ui.openrouterApiKey ?? current.apiKey,
      openrouterModel: ui.openrouterModel || AI_DEFAULTS.OPENROUTER_MODEL,
    };
  }
  return {
    ...base,
    provider: 'openai',
    apiKey: ui.openaiApiKey ?? current.apiKey,
    // Keep a previously chosen OpenAI model instead of resetting it on every save.
    modelName: current.provider === 'openai' && current.modelName ? current.modelName : 'gpt-4o',
  };
}

// ── Public API (shape-compatible with the legacy module) ─────────────────────

export async function getAIConfig(): Promise<AIConfig> {
  await migrateOnce();
  return toUIConfig(await getDPHAIConfig());
}

export async function saveAIConfig(updates: Partial<AIConfig>): Promise<void> {
  await migrateOnce();
  const current = await getDPHAIConfig();
  const nextUI: AIConfig = { ...toUIConfig(current), ...updates };
  await saveDPHAIConfig(toDPHConfig(nextUI, current));
  debug('Saved AI config (UI shape):', updates);
}

/**
 * Get the active model configuration for AI calls — the DPH-native
 * `DPHModelConfig` consumed by `@darkpatternhunter/inference`.
 */
export async function getActiveModelConfig(): Promise<DPHModelConfig> {
  await migrateOnce();
  return getDPHActiveModelConfig();
}

export async function getRateLimitDelay(): Promise<number> {
  await migrateOnce();
  return getDPHRateLimitDelay();
}

export async function isLocalServerReachable(): Promise<boolean> {
  const config = await getAIConfig();
  if (!config.localAiEnabled) return false;
  return dphIsLocalServerReachable(config.localAiHost);
}

/** @deprecated migration is automatic; kept for call-compat. */
export async function migrateLegacySettings(): Promise<void> {
  await migrateOnce();
}
