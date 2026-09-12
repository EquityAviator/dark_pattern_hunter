/**
 * @darkpatternhunter/browser — Message router (service worker side).
 *
 * Migration target: replaces the message-routing logic in
 * `apps/chrome-extension/src/scripts/worker.ts`.
 */

import type { ServiceWorkerMessage } from './message-types.js';

export type MessageHandler = (message: ServiceWorkerMessage, sender: chrome.runtime.MessageSender) => Promise<unknown> | unknown;

/**
 * A message router for the service worker.
 *
 * Behaviorally equivalent: legacy `chrome.runtime.onMessage` handler in worker.ts.
 */
export class MessageRouter {
  private readonly handlers = new Map<string, MessageHandler>();

  /**
   * Register a handler for a message type or action.
   */
  on(key: string, handler: MessageHandler): void {
    this.handlers.set(key, handler);
  }

  /**
   * Route a message to its handler.
   *
   * @returns The handler's result, or `undefined` if no handler was registered.
   */
  async route(
    message: ServiceWorkerMessage,
    sender: chrome.runtime.MessageSender,
  ): Promise<unknown> {
    const key = (message as { type?: string; action?: string }).type ??
      (message as { action?: string }).action;
    if (!key) return undefined;
    const handler = this.handlers.get(key);
    if (!handler) return undefined;
    return handler(message, sender);
  }

  /**
   * Install the router as a `chrome.runtime.onMessage` listener.
   */
  install(): void {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;
    chrome.runtime.onMessage.addListener(
      (message: ServiceWorkerMessage, sender, sendResponse) => {
        this.route(message, sender).then(
          (response) => sendResponse(response),
          (error) => sendResponse({ error: error.message }),
        );
        return true; // Async response.
      },
    );
  }
}
