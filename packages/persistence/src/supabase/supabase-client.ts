/**
 * @darkpatternhunter/persistence — Supabase client.
 *
 * Migration target: replaces `apps/chrome-extension/src/lib/supabaseClient.ts`.
 *
 * Behavioral parity:
 *   - Same PKCE flow config.
 *   - chrome.storage.local as auth storage (survives MV3 SW suspends).
 *   - Same env var fallbacks (REACT_APP_SUPABASE_URL / SUPABASE_URL / globalThis).
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let supabaseClient: SupabaseClient | null = null;

/**
 * chrome.storage.local adapter that implements Supabase's `SupportedStorage` interface.
 *
 * Behaviorally equivalent: legacy `chromeAuthStorage` in supabaseClient.ts.
 */
const chromeAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return null;
    return new Promise((resolve) => {
      chrome.storage.local.get(key, (items) => {
        resolve((items[key] as string) ?? null);
      });
    });
  },
  async setItem(key: string, value: string): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    return new Promise((resolve) => {
      chrome.storage.local.set({ [key]: value }, () => resolve());
    });
  },
  async removeItem(key: string): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    return new Promise((resolve) => {
      chrome.storage.local.remove(key, () => resolve());
    });
  },
};

/**
 * Get the singleton Supabase client.
 *
 * Behaviorally equivalent: legacy `supabaseClient.ts` singleton creation.
 */
export function getSupabaseClient(): SupabaseClient {
  if (supabaseClient) return supabaseClient;

  const url =
    process.env.REACT_APP_SUPABASE_URL ??
    process.env.SUPABASE_URL ??
    (globalThis as { REACT_APP_SUPABASE_URL?: string }).REACT_APP_SUPABASE_URL ??
    'https://invalid.supabase.co';
  const anonKey =
    process.env.REACT_APP_SUPABASE_PUBLISHABLE_DEFAULT_KEY ??
    process.env.SUPABASE_ANON_KEY ??
    (globalThis as { REACT_APP_SUPABASE_PUBLISHABLE_DEFAULT_KEY?: string }).REACT_APP_SUPABASE_PUBLISHABLE_DEFAULT_KEY ??
    'invalid';

  supabaseClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      flowType: 'pkce',
      storage: chromeAuthStorage,
    },
  });

  return supabaseClient;
}

/**
 * Compute the Supabase auth storage key for the current project.
 *
 * Behaviorally equivalent: legacy `getSupabaseAuthStorageKey()`.
 */
export function getSupabaseAuthStorageKey(): string {
  const url =
    process.env.REACT_APP_SUPABASE_URL ??
    'https://invalid.supabase.co';
  try {
    const hostname = new URL(url).hostname;
    const ref = hostname.split('.')[0];
    return `sb-${ref}-auth-token`;
  } catch {
    return 'sb-invalid-auth-token';
  }
}
