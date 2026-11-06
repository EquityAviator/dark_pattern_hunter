/// <reference types="chrome" />

/**
 * DPH service worker (Manifest V3 background script).
 *
 * DPH-native rewrite: the legacy recorder port-forwarding, playground context
 * cache (`save-context`/`get-context`), and `@darkpatternhunter/web` types are
 * gone. What remains is what the extension actually uses:
 *   - side-panel behavior
 *   - Supabase session hydration + OAuth redirect completion
 *   - Google identity sign-in (must run here so launchWebAuthFlow survives)
 *   - screenshot capture for the side panel
 *   - dataset export downloads
 */

import { consumeAuthCallbackUrl } from '../lib/auth';
import { AUTH_RUNTIME_MESSAGE } from '../lib/authConstants';
import {
  hydrateSupabaseSessionFromChromeStorage,
  performGoogleIdentitySignIn,
} from '../lib/googleIdentityOAuth';
import { captureTabScreenshot } from '../utils/screenshotCapture';
import { handlePageControlMessage } from '../agent/RemotePageController.background';
import { handleTabControlMessage } from '../agent/TabsController.background';
import { PRICE_WATCH_ALARM, checkWatchedPrices } from '../agent/priceHistory';

// console-browserify won't work in worker, so we need to use globalThis.console
const console = globalThis.console;

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));

// Keep Supabase session warm in the service worker (browser startup / extension reload).
void hydrateSupabaseSessionFromChromeStorage();
chrome.runtime.onStartup.addListener(() => {
  void hydrateSupabaseSessionFromChromeStorage();
});
chrome.runtime.onInstalled.addListener(() => {
  void hydrateSupabaseSessionFromChromeStorage();
});

/**
 * Email confirmation / password recovery links use `redirectTo` (often
 * `https://<extension-id>.chromiumapp.org/supabase-auth`). That opens a normal tab;
 * complete the session here so the user does not get stuck on a blank redirect.
 */
const chromiumAppAuthTabsHandled = new Set<number>();

function isChromiumAppAuthRedirectUrl(url: string): boolean {
  try {
    const id = chrome.runtime.id;
    const u = new URL(url);
    return u.hostname === `${id}.chromiumapp.org`;
  } catch {
    return false;
  }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete' || !tab.url) {
    return;
  }
  if (!isChromiumAppAuthRedirectUrl(tab.url)) {
    return;
  }
  if (chromiumAppAuthTabsHandled.has(tabId)) {
    return;
  }
  if (!/[#?].*(?:code|access_token|refresh_token|error)/i.test(tab.url)) {
    return;
  }

  chromiumAppAuthTabsHandled.add(tabId);
  void (async () => {
    try {
      const result = await consumeAuthCallbackUrl(tab.url!);
      if (result.success) {
        try {
          await chrome.tabs.remove(tabId);
        } catch {
          /* tab may already be closed */
        }
      } else {
        console.error(
          '[ServiceWorker] Supabase email/link callback failed:',
          result.error,
        );
        chromiumAppAuthTabsHandled.delete(tabId);
      }
    } catch (e) {
      console.error('[ServiceWorker] consumeAuthCallbackUrl', e);
      chromiumAppAuthTabsHandled.delete(tabId);
    }
  })();
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chromiumAppAuthTabsHandled.delete(tabId);
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // Journey agent (vendored page-agent): tab operations + page-control proxy
  // between the side-panel agent and the content-script PageController.
  if (request?.type === 'TAB_CONTROL') {
    return handleTabControlMessage(request, sender, sendResponse);
  }
  if (request?.type === 'PAGE_CONTROL') {
    return handlePageControlMessage(request, sender, sendResponse);
  }

  // Google OAuth: must run in service worker so launchWebAuthFlow survives popup close.
  if (request?.type === AUTH_RUNTIME_MESSAGE.GOOGLE_SIGN_IN) {
    void (async () => {
      try {
        const result = await performGoogleIdentitySignIn();
        if (result.success) {
          sendResponse({
            success: true as const,
            data: result.data ?? null,
          });
        } else {
          sendResponse({ success: false as const, error: result.error });
        }
      } catch (e) {
        sendResponse({
          success: false as const,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    })();
    return true;
  }

  // Handle screenshot capture request
  if (request.action === 'captureScreenshot') {
    if (sender.tab && sender.tab.id !== undefined) {
      // Use debugger API for automatic operation without user interaction
      (async () => {
        try {
          const dataUrl = await captureTabScreenshot(sender.tab!.id!);
          sendResponse(dataUrl);
        } catch (error) {
          console.error(
            '[ServiceWorker] Failed to capture screenshot:',
            error,
          );
          sendResponse(null);
        }
      })();
      return true; // Keep the message channel open for async response
    } else {
      console.error('[ServiceWorker] No valid tab for screenshot capture');
      sendResponse(null);
      return true;
    }
  }

  // Handle dataset export download
  if (request.action === 'downloadDataset') {
    const { data, filename } = request;
    if (!data || !filename) {
      sendResponse({ success: false, error: 'Missing data or filename' });
      return true;
    }

    try {
      // Convert string data to blob URL (pretty JSON array)
      const blob = new Blob([data], { type: 'application/json' });
      const blobUrl = URL.createObjectURL(blob);

      // Use Chrome Downloads API
      chrome.downloads.download(
        {
          url: blobUrl,
          filename: filename,
          saveAs: true,
        },
        (downloadId) => {
          // Clean up blob URL after a short delay
          setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);

          if (chrome.runtime.lastError) {
            console.error(
              '[ServiceWorker] Download error:',
              chrome.runtime.lastError,
            );
            sendResponse({
              success: false,
              error: chrome.runtime.lastError.message,
            });
          } else {
            sendResponse({ success: true, downloadId });
          }
        },
      );
    } catch (error) {
      console.error('[ServiceWorker] Failed to create download:', error);
      sendResponse({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
    return true; // Keep the message channel open for async response
  }

  // Unknown message — do not hold the channel open.
  return false;
});

// Price watch (Phase 6B): re-visit watched products once a day, when turned on in the extension.
chrome.alarms?.onAlarm.addListener((alarm) => {
  if (alarm.name === PRICE_WATCH_ALARM) void checkWatchedPrices();
});
