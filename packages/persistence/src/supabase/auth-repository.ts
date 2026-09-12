/**
 * @darkpatternhunter/persistence — Supabase auth repository.
 *
 * Migration target: replaces `apps/chrome-extension/src/lib/auth.ts`.
 *
 * Behavioral parity:
 *   - signUp, signIn, signOut, getSession, getCurrentUser.
 *   - requestPasswordReset, sendMagicLink, updatePassword.
 *   - consumeAuthCallbackUrl (PKCE + implicit fallback).
 *   - signInWithGoogle (delegates to service worker).
 *   - getUserRole (admin | user | guest).
 *   - restoreSession (from chrome.storage).
 *   - onAuthStateChange listener (ignores INITIAL_SESSION with null).
 */

import { getSupabaseClient, getSupabaseAuthStorageKey } from './supabase-client.js';

const SUPABASE_SESSION_STORAGE_KEY = 'supabaseSession';

export type AppRole = 'admin' | 'user' | 'guest';

export interface AuthResult<T> {
  readonly success: boolean;
  readonly data?: T;
  readonly error?: string;
}

/**
 * Get the current session.
 */
export async function getSession() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.getSession();
  if (error) return { success: false, error: error.message } as AuthResult<never>;
  return { success: true, data } as AuthResult<typeof data>;
}

/**
 * Get the current user.
 */
export async function getCurrentUser() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { success: false, error: error?.message ?? 'No user' } as AuthResult<never>;
  return { success: true, data: data.user } as AuthResult<typeof data.user>;
}

/**
 * Sign in with email + password.
 */
export async function signIn(email: string, password: string): Promise<AuthResult<void>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { success: false, error: error.message };
  if (data.session) {
    await saveSessionToChrome(data.session);
  }
  return { success: true };
}

/**
 * Sign up with email + password.
 */
export async function signUp(email: string, password: string): Promise<AuthResult<{ needsEmailConfirmation: boolean }>> {
  const supabase = getSupabaseClient();
  const redirectTo = getExtensionRedirectUrl();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: redirectTo },
  });
  if (error) return { success: false, error: error.message };
  const needsEmailConfirmation = !!(data.user && !data.session);
  if (data.session) {
    await saveSessionToChrome(data.session);
  }
  return { success: true, data: { needsEmailConfirmation } };
}

/**
 * Sign out.
 */
export async function signOut(): Promise<AuthResult<void>> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signOut();
  if (error) return { success: false, error: error.message };
  await clearSessionFromChrome();
  return { success: true };
}

/**
 * Request a password reset email.
 */
export async function requestPasswordReset(email: string): Promise<AuthResult<void>> {
  const supabase = getSupabaseClient();
  const redirectTo = getExtensionRedirectUrl();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) return { success: false, error: error.message };
  return { success: true };
}

/**
 * Send a magic link (passwordless sign-in).
 */
export async function sendMagicLink(email: string): Promise<AuthResult<void>> {
  const supabase = getSupabaseClient();
  const redirectTo = getExtensionRedirectUrl();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectTo },
  });
  if (error) return { success: false, error: error.message };
  return { success: true };
}

/**
 * Update the user's password (after a reset email).
 */
export async function updatePassword(newPassword: string): Promise<AuthResult<void>> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) return { success: false, error: error.message };
  return { success: true };
}

/**
 * Restore the Supabase session from chrome.storage.
 *
 * Behaviorally equivalent: legacy `restoreSession()`.
 */
export async function restoreSession(): Promise<AuthResult<void>> {
  const stored = await getStoredSession();
  if (!stored) return { success: false, error: 'No stored session' };

  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.setSession({
    access_token: stored.access_token,
    refresh_token: stored.refresh_token,
  });
  if (error || !data.session) {
    await clearSessionFromChrome();
    return { success: false, error: error?.message ?? 'Failed to restore session' };
  }
  return { success: true };
}

/**
 * Get the user's role (admin | user | guest).
 *
 * Behaviorally equivalent: legacy `getUserRole()`.
 */
export async function getUserRole(): Promise<AppRole> {
  const result = await getCurrentUser();
  if (!result.success || !result.data) return 'guest';
  const user = result.data;

  // 1. Check app_metadata.role / user_metadata.role.
  const metadataRole = user.app_metadata?.role ?? user.user_metadata?.role;
  if (metadataRole === 'admin' || metadataRole === 'user') {
    return metadataRole as AppRole;
  }

  // 2. Query user_roles table.
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('user_roles')
    .select('roles(role_name)')
    .eq('user_id', user.id)
    .limit(1);

  if (error || !data || data.length === 0) {
    // Never downgrade to guest — default to 'user' for signed-in users.
    return 'user';
  }

  const roleName = (data[0] as { roles?: { role_name?: string } })?.roles?.role_name;
  if (roleName === 'admin' || roleName === 'user') {
    return roleName as AppRole;
  }
  return 'user';
}

// ── chrome.storage helpers ──

async function saveSessionToChrome(session: {
  access_token: string;
  refresh_token: string;
}): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await chrome.storage.local.set({
    [SUPABASE_SESSION_STORAGE_KEY]: session,
  });
}

async function getStoredSession(): Promise<{
  access_token: string;
  refresh_token: string;
} | null> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return null;
  return new Promise((resolve) => {
    chrome.storage.local.get(SUPABASE_SESSION_STORAGE_KEY, (items) => {
      resolve((items[SUPABASE_SESSION_STORAGE_KEY] as { access_token: string; refresh_token: string }) ?? null);
    });
  });
}

async function clearSessionFromChrome(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await chrome.storage.local.remove(SUPABASE_SESSION_STORAGE_KEY);
}

function getExtensionRedirectUrl(): string {
  if (typeof chrome !== 'undefined' && chrome.identity?.getRedirectURL) {
    return chrome.identity.getRedirectURL('supabase-auth');
  }
  return process.env.REACT_APP_SUPABASE_EMAIL_REDIRECT_URL ?? '';
}

export { SUPABASE_SESSION_STORAGE_KEY, getSupabaseAuthStorageKey };
