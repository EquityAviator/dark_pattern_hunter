/**
 * @darkpatternhunter/configuration — AI settings (v2) and runtime resolution.
 *
 * One `chrome.storage.local` record, `dph-ai-settings`:
 *   - the active provider + model (what every feature uses),
 *   - per-provider memory (API key, base URL, cached model list, overrides),
 *     so switching providers never loses a key,
 *   - user-defined providers from "Other",
 *   - optional per-role models (the Journey navigator, Phase 4).
 *
 * `resolveActiveModel()` is the only place a runtime `DPHModelConfig` is
 * built. Older storage layouts (`dph-ai-*`, `dph*`, and the first UI keys)
 * are migrated once and removed after the new record is written.
 */

import type { DPHModelConfig, VLMode } from './model-config.js';
import {
  type CustomProviderDef,
  type ProviderKind,
  type ProviderSpec,
  getProviderSpec,
  normalizeBaseUrl,
} from './providers.js';

export const AI_SETTINGS_KEY = 'dph-ai-settings';

/** A model as reported by a provider (plus capability hints). */
export interface ModelInfo {
  readonly id: string;
  readonly label?: string;
  /** Context the server will actually use (loaded / configured). Plan with this. */
  readonly contextTokens?: number;
  /** The model's maximum context (local models that are not loaded yet). */
  readonly maxContextTokens?: number;
  /** Accepts images (needed for screenshot detection). Undefined: unknown. */
  readonly vision?: boolean;
  /** Supports tool / function calling (needed by Journey mode). Undefined: unknown. */
  readonly tools?: boolean;
  readonly reasoning?: boolean;
  /** Local servers: currently loaded in memory. */
  readonly loaded?: boolean;
  /** Free tier (OpenRouter `:free` / zero price). */
  readonly free?: boolean;
  /** Where the capability data came from. */
  readonly source: 'api' | 'hint' | 'none';
}

/** User corrections for a model whose capabilities are unknown or wrong. */
export interface ModelOverride {
  readonly vision?: boolean;
  readonly tools?: boolean;
  readonly contextTokens?: number;
  readonly vlMode?: VLMode;
}

export interface ProviderSettings {
  readonly apiKey?: string;
  /** Base URL when it differs from the registry default. */
  readonly baseUrl?: string;
  readonly models?: readonly ModelInfo[];
  readonly modelsFetchedAt?: number;
  /** Last model chosen for this provider (restored when switching back). */
  readonly lastModel?: string;
  readonly overrides?: Readonly<Record<string, ModelOverride>>;
}

export interface ModelRef {
  readonly providerId: string;
  readonly modelId: string;
}

/** What a model is used for. */
export type ModelRole = 'detection' | 'navigator';

export interface AISettings {
  readonly version: 2;
  readonly mode: ProviderKind;
  readonly active?: ModelRef;
  readonly providers: Readonly<Record<string, ProviderSettings>>;
  readonly customProviders: readonly CustomProviderDef[];
  /** Per-role models; a missing role uses `active`. */
  readonly roles?: Readonly<Partial<Record<ModelRole, ModelRef>>>;
}

export const EMPTY_AI_SETTINGS: AISettings = Object.freeze({
  version: 2,
  mode: 'cloud',
  providers: {},
  customProviders: [],
}) as AISettings;

// ── Storage ──────────────────────────────────────────────────────────────────

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && !!chrome.storage?.local;
}

let migration: Promise<void> | null = null;

export async function loadAISettings(): Promise<AISettings> {
  if (!hasChromeStorage()) return EMPTY_AI_SETTINGS;
  migration ??= migrateStoredSettings().catch(() => undefined);
  await migration;
  const items = await chrome.storage.local.get(AI_SETTINGS_KEY);
  return normalizeSettings(items[AI_SETTINGS_KEY]);
}

export async function saveAISettings(settings: AISettings): Promise<void> {
  if (!hasChromeStorage()) return;
  await chrome.storage.local.set({ [AI_SETTINGS_KEY]: settings });
}

/** Read-modify-write helper. */
export async function updateAISettings(fn: (s: AISettings) => AISettings): Promise<AISettings> {
  const next = fn(await loadAISettings());
  await saveAISettings(next);
  return next;
}

function normalizeSettings(raw: unknown): AISettings {
  if (!raw || typeof raw !== 'object' || (raw as AISettings).version !== 2) return EMPTY_AI_SETTINGS;
  const s = raw as AISettings;
  return {
    version: 2,
    mode: s.mode === 'local' ? 'local' : 'cloud',
    active: s.active,
    providers: s.providers ?? {},
    customProviders: s.customProviders ?? [],
    roles: s.roles,
  };
}

// ── Pure updates (used by the settings UI) ───────────────────────────────────

export function withProvider(
  s: AISettings,
  providerId: string,
  patch: Partial<ProviderSettings>,
): AISettings {
  return { ...s, providers: { ...s.providers, [providerId]: { ...s.providers[providerId], ...patch } } };
}

/** Make a provider + model the active one (and remember it for that provider). */
export function withActiveModel(s: AISettings, providerId: string, modelId: string): AISettings {
  const spec = getProviderSpec(providerId, s.customProviders);
  return {
    ...withProvider(s, providerId, { lastModel: modelId }),
    mode: spec?.kind ?? s.mode,
    active: { providerId, modelId },
  };
}

/**
 * Give a role its own model, or (`undefined`) make it follow the active
 * model again. Journey mode's navigator needs tool calling, which a vision
 * model used for detection may lack.
 */
export function withRoleModel(s: AISettings, role: ModelRole, ref: ModelRef | undefined): AISettings {
  const { [role]: _old, ...rest } = s.roles ?? {};
  const roles = ref ? { ...rest, [role]: ref } : rest;
  return {
    ...(ref ? withProvider(s, ref.providerId, { lastModel: ref.modelId }) : s),
    roles: Object.keys(roles).length ? roles : undefined,
  };
}

export function withCustomProvider(s: AISettings, def: CustomProviderDef): AISettings {
  return { ...s, customProviders: [...s.customProviders.filter((c) => c.id !== def.id), def] };
}

export function withoutCustomProvider(s: AISettings, id: string): AISettings {
  const { [id]: _removed, ...providers } = s.providers;
  return {
    ...s,
    customProviders: s.customProviders.filter((c) => c.id !== id),
    providers,
    active: s.active?.providerId === id ? undefined : s.active,
  };
}

export function withModelOverride(
  s: AISettings,
  providerId: string,
  modelId: string,
  override: ModelOverride,
): AISettings {
  const current = s.providers[providerId]?.overrides ?? {};
  return withProvider(s, providerId, { overrides: { ...current, [modelId]: { ...current[modelId], ...override } } });
}

// ── Resolution ───────────────────────────────────────────────────────────────

/** Effective base URL for a provider (user value or registry default). */
export function providerBaseUrl(s: AISettings, spec: ProviderSpec): string {
  return normalizeBaseUrl(spec, s.providers[spec.id]?.baseUrl || spec.baseUrl);
}

/** Model info merged with the user's overrides. */
export function effectiveModelInfo(s: AISettings, ref: ModelRef): ModelInfo & ModelOverride {
  const p = s.providers[ref.providerId];
  const info = p?.models?.find((m) => m.id === ref.modelId) ?? { id: ref.modelId, source: 'none' as const };
  const o = p?.overrides?.[ref.modelId] ?? {};
  return {
    ...info,
    ...(o.vision !== undefined ? { vision: o.vision } : {}),
    ...(o.tools !== undefined ? { tools: o.tools } : {}),
    ...(o.contextTokens ? { contextTokens: o.contextTokens } : {}),
    vlMode: o.vlMode,
  };
}

/**
 * Build the runtime model config for a role. Returns null when no model is
 * selected or the provider is unknown.
 */
export function resolveActiveModel(s: AISettings, role: ModelRole = 'detection'): DPHModelConfig | null {
  const ref = s.roles?.[role] ?? s.active;
  if (!ref?.modelId) return null;
  const spec = getProviderSpec(ref.providerId, s.customProviders);
  if (!spec) return null;
  const p = s.providers[spec.id] ?? {};
  const info = effectiveModelInfo(s, ref);
  const isLocal = spec.kind === 'local';
  const free = info.free || ref.modelId.endsWith(':free');
  return {
    provider: spec.id,
    protocol: spec.protocol,
    isLocal,
    discovery: spec.discovery,
    modelName: ref.modelId,
    baseUrl: providerBaseUrl(s, spec),
    // Local servers accept any key; the OpenAI SDK refuses an empty one.
    apiKey: p.apiKey || (isLocal ? 'not-needed' : undefined),
    vlMode: info.vlMode,
    // Local reasoning models spend part of the budget thinking.
    maxTokens: isLocal ? 8192 : 4096,
    temperature: info.vlMode === 'vlm-ui-tars' ? 0 : 0.1,
    // Unknown counts as "try images"; only a known text-only model is false.
    supportsImages: info.vision !== false,
    supportsTools: info.tools,
    contextTokens: info.contextTokens,
    extraConfig: {
      ...(spec.headers ? { headers: { ...spec.headers } } : {}),
      dangerouslyAllowBrowser: true,
      rateLimitDelayMs: free ? 3000 : spec.rateLimitDelayMs,
    },
  };
}

export interface AISettingsAssessment {
  /** Settings are complete (reachability of local servers is checked separately). */
  readonly configured: boolean;
  readonly reason: string | null;
  readonly spec?: ProviderSpec;
  readonly model?: ModelInfo & ModelOverride;
  /** Model can take screenshots (false only when known text-only). */
  readonly canSeeImages: boolean;
  /** Model can drive Journey mode (false only when known without tools). */
  readonly canUseTools: boolean;
}

/** Offline completeness check shared by every panel. */
export function assessAISettings(s: AISettings, role: ModelRole = 'detection'): AISettingsAssessment {
  const ref = s.roles?.[role] ?? s.active;
  const base = { canSeeImages: false, canUseTools: false };
  if (!ref) return { ...base, configured: false, reason: 'No AI model selected — open Settings.' };
  const spec = getProviderSpec(ref.providerId, s.customProviders);
  if (!spec) return { ...base, configured: false, reason: `Unknown provider "${ref.providerId}" — choose one in Settings.` };
  if (spec.keyRequired && !s.providers[spec.id]?.apiKey) {
    return { ...base, spec, configured: false, reason: `${spec.name} API key missing — add it in Settings.` };
  }
  if (!ref.modelId) return { ...base, spec, configured: false, reason: `No ${spec.name} model selected.` };
  const model = effectiveModelInfo(s, ref);
  return {
    configured: true,
    reason: null,
    spec,
    model,
    canSeeImages: model.vision !== false,
    canUseTools: model.tools !== false,
  };
}

// ── Public runtime API (stable for features) ─────────────────────────────────

export async function getActiveModelConfig(role: ModelRole = 'detection'): Promise<DPHModelConfig> {
  const resolved = resolveActiveModel(await loadAISettings(), role);
  if (!resolved) throw new Error('No AI model selected — open Settings and choose a provider and model.');
  return resolved;
}

export async function getRateLimitDelay(): Promise<number> {
  const resolved = resolveActiveModel(await loadAISettings());
  return (resolved?.extraConfig?.rateLimitDelayMs as number | undefined) ?? 500;
}

// ── Migration from earlier layouts ───────────────────────────────────────────

/** `dph-ai-*` keys (v1). */
const V1_KEYS = {
  PROVIDER: 'dph-ai-provider',
  API_KEY: 'dph-ai-api-key',
  MODEL_NAME: 'dph-ai-model-name',
  VL_MODE: 'dph-ai-vl-mode',
  LOCAL_HOST: 'dph-ai-local-host',
  OPENROUTER_MODEL: 'dph-ai-openrouter-model',
  DISABLE_IMAGES: 'dph-ai-disable-images',
} as const;
/** `dph*` camelCase keys (v0). */
const V0_KEYS = ['dphProvider', 'dphApiKey', 'dphModelName', 'dphVlMode', 'dphLocalHost', 'dphOpenrouterModel'] as const;
/** First settings-UI keys. */
const UI_KEYS = [
  'aiProvider',
  'openaiApiKey',
  'openrouterApiKey',
  'openrouterModel',
  'localAiEnabled',
  'localAiHost',
  'selectedModel',
] as const;

type Legacy = Record<string, unknown>;
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined);

/**
 * Pure migration: old key/value items → v2 settings (null when nothing to migrate).
 * Exported for tests.
 */
export function migrateLegacyItems(items: Legacy): AISettings | null {
  let s: AISettings = EMPTY_AI_SETTINGS;
  let found = false;

  const apply = (providerRaw: string | undefined, fields: {
    apiKey?: string;
    host?: string;
    model?: string;
    vlMode?: string;
    disableImages?: boolean;
  }) => {
    if (!providerRaw) return;
    // ui-tars was an OpenAI-compatible local server on :8000 — vLLM's slot.
    const providerId = providerRaw === 'ui-tars' ? 'vllm' : providerRaw;
    const spec = getProviderSpec(providerId);
    if (!spec) return;
    found = true;
    s = withProvider(s, providerId, {
      ...(fields.apiKey ? { apiKey: fields.apiKey } : {}),
      ...(fields.host && spec.kind === 'local' ? { baseUrl: normalizeBaseUrl(spec, fields.host) } : {}),
    });
    if (fields.model) {
      s = withActiveModel(s, providerId, fields.model);
      if (fields.vlMode || fields.disableImages) {
        s = withModelOverride(s, providerId, fields.model, {
          ...(fields.vlMode ? { vlMode: fields.vlMode as VLMode } : {}),
          ...(fields.disableImages ? { vision: false } : {}),
        });
      }
    }
  };

  // Oldest first, so newer layouts win.
  if (UI_KEYS.some((k) => items[k] !== undefined)) {
    // The first UI kept both cloud keys; carry both over.
    if (str(items.openaiApiKey)) {
      s = withProvider(s, 'openai', { apiKey: str(items.openaiApiKey) });
      found = true;
    }
    if (str(items.openrouterApiKey)) {
      s = withProvider(s, 'openrouter', { apiKey: str(items.openrouterApiKey) });
      found = true;
    }
    const ui = str(items.aiProvider) ?? (items.localAiEnabled ? 'local' : undefined);
    if (ui === 'local') apply('lmstudio', { host: str(items.localAiHost), model: str(items.selectedModel) });
    else if (ui === 'openrouter') apply('openrouter', { model: str(items.openrouterModel) });
    else if (ui === 'openai') apply('openai', { model: 'gpt-4o' });
  }
  if (V0_KEYS.some((k) => items[k] !== undefined)) {
    const p = str(items.dphProvider);
    apply(p, {
      apiKey: str(items.dphApiKey),
      host: str(items.dphLocalHost),
      model: p === 'openrouter' ? str(items.dphOpenrouterModel) : str(items.dphModelName),
      vlMode: str(items.dphVlMode),
    });
  }
  if (Object.values(V1_KEYS).some((k) => items[k] !== undefined)) {
    const p = str(items[V1_KEYS.PROVIDER]) ?? 'openai';
    apply(p, {
      apiKey: str(items[V1_KEYS.API_KEY]),
      host: str(items[V1_KEYS.LOCAL_HOST]),
      model: p === 'openrouter' ? str(items[V1_KEYS.OPENROUTER_MODEL]) : str(items[V1_KEYS.MODEL_NAME]),
      vlMode: str(items[V1_KEYS.VL_MODE]),
      disableImages: items[V1_KEYS.DISABLE_IMAGES] === true,
    });
  }
  return found ? s : null;
}

async function migrateStoredSettings(): Promise<void> {
  const oldKeys = [...Object.values(V1_KEYS), ...V0_KEYS, ...UI_KEYS];
  const items = await chrome.storage.local.get([AI_SETTINGS_KEY, ...oldKeys]);
  const hasOld = oldKeys.some((k) => items[k] !== undefined);
  if (!hasOld) return;
  if (!items[AI_SETTINGS_KEY]) {
    const migrated = migrateLegacyItems(items);
    if (migrated) {
      await saveAISettings(migrated);
      // Only drop the old keys once the new record reads back.
      const check = await chrome.storage.local.get(AI_SETTINGS_KEY);
      if (!check[AI_SETTINGS_KEY]) return;
    }
  }
  await chrome.storage.local.remove(oldKeys);
}
