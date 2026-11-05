/**
 * AI readiness for every panel.
 *
 * One check (`assessAISettings` from @darkpatternhunter/configuration) says
 * whether the settings are complete; for local servers a probe (model
 * discovery) adds whether the server answers. Re-evaluated whenever the AI
 * settings change in chrome.storage.
 */

import {
  AI_SETTINGS_KEY,
  type AISettings,
  assessAISettings,
  getProviderSpec,
  loadAISettings,
  providerBaseUrl,
} from '@darkpatternhunter/configuration';
import { probeProvider } from '@darkpatternhunter/inference';
import { useCallback, useEffect, useState } from 'react';

export interface AIReadyState {
  isReady: boolean;
  errorMessage: string | null;
  /** e.g. "Ollama · qwen3.5:9b" */
  label: string | null;
  isLocal: boolean;
  /** Local server answered (always true for cloud providers). */
  isLocalServerReachable: boolean;
  /** False only when the model is known to be text-only. */
  canSeeImages: boolean;
  /**
   * Journey mode's navigator can call tools: the separate Journey model when
   * one is set in Settings, else the active model (false only when known to lack them).
   */
  canUseTools: boolean;
  /** "Provider · model" of a separate Journey model, when set. */
  navigatorLabel: string | null;
}

const NOT_READY: AIReadyState = {
  isReady: false,
  errorMessage: null,
  label: null,
  isLocal: false,
  isLocalServerReachable: false,
  canSeeImages: false,
  canUseTools: false,
  navigatorLabel: null,
};

export async function evaluateAIReadiness(settings?: AISettings): Promise<AIReadyState> {
  const s = settings ?? (await loadAISettings());
  const a = assessAISettings(s);
  const nav = s.roles?.navigator ? assessAISettings(s, 'navigator') : a;
  const navigatorLabel = s.roles?.navigator && nav.spec ? `${nav.spec.name} · ${s.roles.navigator.modelId}` : null;
  const label = a.spec && s.active ? `${a.spec.name} · ${s.active.modelId}` : null;
  if (!a.configured || !a.spec) return { ...NOT_READY, errorMessage: a.reason, label, navigatorLabel };
  const isLocal = a.spec.kind === 'local';
  let reachable = true;
  let errorMessage: string | null = null;
  if (isLocal) {
    const probe = await probeProvider(
      { spec: a.spec, baseUrl: providerBaseUrl(s, a.spec), apiKey: s.providers[a.spec.id]?.apiKey },
      { timeoutMs: 2500 },
    );
    reachable = probe.ok;
    if (!probe.ok) errorMessage = probe.error?.message ?? `${a.spec.name} is not reachable`;
  }
  return {
    isReady: reachable,
    errorMessage,
    label,
    isLocal,
    isLocalServerReachable: reachable,
    canSeeImages: a.canSeeImages,
    canUseTools: nav.configured && nav.canUseTools,
    navigatorLabel,
  };
}

/** Readiness plus the settings it was computed from. */
export function useGlobalAIConfig() {
  const [settings, setSettings] = useState<AISettings | null>(null);
  const [readyState, setReadyState] = useState<AIReadyState>(NOT_READY);
  const [isLoading, setIsLoading] = useState(true);

  const refreshConfig = useCallback(async () => {
    try {
      const s = await loadAISettings();
      setSettings(s);
      setReadyState(await evaluateAIReadiness(s));
    } catch (error) {
      setReadyState({ ...NOT_READY, errorMessage: `Failed to load AI settings: ${String(error)}` });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshConfig();
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && AI_SETTINGS_KEY in changes) void refreshConfig();
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, [refreshConfig]);

  return { settings, readyState, isLoading, refreshConfig };
}

/** Just the ready state. */
export function useAIReadyState(): AIReadyState {
  return useGlobalAIConfig().readyState;
}

/** Display name of the active provider (for labels outside Settings). */
export function activeProviderName(s: AISettings | null): string | null {
  if (!s?.active) return null;
  return getProviderSpec(s.active.providerId, s.customProviders)?.name ?? s.active.providerId;
}
