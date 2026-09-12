/**
 * @darkpatternhunter/browser — Chrome extension message types.
 *
 * Migration target: replaces the inline message-type strings scattered across
 * `apps/chrome-extension/src/scripts/worker.ts`, `event-recorder-bridge.ts`,
 * and `guard-highlighter.ts`.
 */

/**
 * Messages sent from the side panel / popup to the service worker.
 */
export type ServiceWorkerMessage =
  | { readonly type: 'DPH_AUTH_GOOGLE_SIGN_IN' }
  | { readonly action: 'captureScreenshot'; readonly tabId?: number }
  | { readonly action: 'downloadDataset'; readonly blob: Blob; readonly filename: string }
  | { readonly action: 'live-guard-scan'; readonly tabId: number }
  | { readonly action: 'live-guard-clear'; readonly tabId: number }
  | { readonly action: 'live-guard-focus'; readonly tabId: number; readonly patternIndex: number }
  | { readonly action: 'SAVE_CONTEXT'; readonly id: string; readonly context: unknown }
  | { readonly action: 'GET_CONTEXT'; readonly id: string };

/**
 * Messages sent from the side panel to content scripts.
 */
export type ContentScriptMessage =
  | {
      readonly action: 'live-guard-show-highlights';
      readonly patterns: readonly unknown[];
      readonly isNormalized: boolean;
    }
  | { readonly action: 'live-guard-clear-highlights' }
  | { readonly action: 'live-guard-focus-pattern'; readonly index: number }
  | { readonly action: 'live-guard-unfocus-pattern' }
  | {
      readonly action: 'ping';
    }
  | {
      readonly action: 'start' | 'stop' | 'getEvents' | 'clearEvents';
      readonly sessionId?: string;
    };

/**
 * Send a message to the service worker.
 */
export async function sendToServiceWorker(message: ServiceWorkerMessage): Promise<unknown> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    throw new Error('chrome.runtime.sendMessage not available');
  }
  return chrome.runtime.sendMessage(message);
}

/**
 * Send a message to a content script in a specific tab.
 */
export async function sendToContentScript(
  tabId: number,
  message: ContentScriptMessage,
): Promise<unknown> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.sendMessage) {
    throw new Error('chrome.tabs.sendMessage not available');
  }
  return chrome.tabs.sendMessage(tabId, message);
}
