/// <reference types="chrome" />
/**
 * Session state for the workspace shell: the user's role and e-mail
 * (Supabase), and the active AI configuration. Logic moved unchanged from the
 * former popup shell (`popup/index.tsx`): one-time session restore, re-sync
 * when the auth keys change, and AI settings reload on `dph-ai-*` changes.
 */
import {
  type AISettings,
  assessAISettings,
  loadAISettings,
} from '@darkpatternhunter/configuration';
import { useEffect, useRef, useState } from 'react';
import {
  type AppRole,
  getCurrentUser,
  getUserRole,
  restoreSession,
} from '../../lib/auth';
import { SUPABASE_SESSION_STORAGE_KEY } from '../../lib/authConstants';
import { useAIReadyState } from '../../hooks/useGlobalAIConfig';
import { getSupabaseAuthStorageKey } from '../../lib/supabaseClient';

export interface AIStatus {
  /** A model is selected and its provider answered (the AI ready check). */
  readonly configured: boolean;
  /** "Provider · model" when configured, else the reason it is not. */
  readonly label: string;
  readonly modelId?: string;
  readonly providerName?: string;
}

export function describeAI(settings: AISettings | null): AIStatus {
  if (!settings) return { configured: false, label: 'AI not configured' };
  const a = assessAISettings(settings);
  if (!a.configured || !a.spec || !settings.active)
    return { configured: false, label: a.reason ?? 'AI not configured' };
  return {
    configured: true,
    label: `${a.spec.name} · ${settings.active.modelId}`,
    modelId: settings.active.modelId,
    providerName: a.spec.name,
  };
}

/**
 * UI preview builds only (`DPH_UI_PREVIEW_ROLE=admin` at build time): show the
 * screens of that role without signing in, to check the layout. Normal builds
 * define it as '' and the real role is used.
 */
const PREVIEW_ROLE = (process.env.DPH_UI_PREVIEW_ROLE ?? '') as AppRole | '';

export function useWorkspaceSession(): {
  role: AppRole;
  email: string | null;
  ai: AIStatus;
  roleLoaded: boolean;
} {
  const session = useRealSession();
  return PREVIEW_ROLE ? { ...session, role: PREVIEW_ROLE } : session;
}

function useRealSession(): {
  role: AppRole;
  email: string | null;
  ai: AIStatus;
  roleLoaded: boolean;
} {
  const roleSyncInFlight = useRef(false);
  const [role, setRole] = useState<AppRole>('guest');
  const [roleLoaded, setRoleLoaded] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [aiSettings, setAiSettings] = useState<AISettings | null>(null);

  // AI config (lazily migrated by loadAISettings); refresh on storage changes.
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void loadAISettings().then((c) => {
        if (!cancelled) setAiSettings(c);
      });
    };
    load();
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (
        areaName === 'local' &&
        Object.keys(changes).some((k) => k.startsWith('dph-ai-'))
      )
        load();
    };
    chrome.storage?.onChanged?.addListener(listener);
    return () => {
      cancelled = true;
      chrome.storage?.onChanged?.removeListener(listener);
    };
  }, []);

  // Role and e-mail.
  useEffect(() => {
    const loadRole = async (restore: boolean) => {
      if (roleSyncInFlight.current) return;
      roleSyncInFlight.current = true;
      try {
        if (restore) await restoreSession();
        const roleRes = await getUserRole();
        setRole(roleRes.success ? (roleRes.data ?? 'guest') : 'guest');
        const userRes = await getCurrentUser();
        setEmail(userRes.success ? (userRes.data?.email ?? null) : null);
      } finally {
        roleSyncInFlight.current = false;
        setRoleLoaded(true);
      }
    };
    void loadRole(true);
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      // Prevent restoreSession -> storage update -> onChanged -> restoreSession loops.
      if (areaName !== 'local') return;
      const authKey = getSupabaseAuthStorageKey();
      if (!changes[SUPABASE_SESSION_STORAGE_KEY] && !changes[authKey]) return;
      void loadRole(false);
    };
    chrome.storage?.onChanged?.addListener(listener);
    return () => {
      chrome.storage?.onChanged?.removeListener(listener);
    };
  }, []);

  // Selected model (settings) and whether it is actually reachable (ready check).
  const ready = useAIReadyState();
  const selected = describeAI(aiSettings);
  const ai: AIStatus =
    selected.configured && !ready.isReady
      ? {
          ...selected,
          configured: false,
          label: ready.errorMessage ?? 'Model not reachable',
        }
      : selected;
  return { role, email, ai, roleLoaded };
}
