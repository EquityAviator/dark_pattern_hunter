/**
 * DPH Guard Highlighter — content script.
 *
 * Replaces the legacy 918-line `live-guard/guardHighlighter.ts`. Owns the
 * Shadow-DOM overlay on the page and responds to Live Guard messages from
 * the side panel by driving `@darkpatternhunter/browser`'s `Highlighter`.
 *
 * Detection bboxes arrive in screenshot image pixels with a `captureContext`
 * anchor; `bbox-overlay.resolveBbox` maps them to document CSS pixels.
 */

/// <reference types="chrome" />
import { Highlighter } from '@darkpatternhunter/browser';
import type { DarkPatternDetection } from '@darkpatternhunter/domain';
import { initPageController } from '../agent/RemotePageController.content';

const highlighter = new Highlighter();

// Journey agent's page side (DOM indexing, actions, mask, capture handshake).
// Its PAGE_CONTROL listener ignores Live Guard messages and vice versa.
initPageController();

chrome.runtime.onMessage.addListener(
  (
    message: {
      action?: string;
      patterns?: readonly DarkPatternDetection[];
      isNormalized?: boolean;
      index?: number;
    },
    _sender,
    sendResponse,
  ) => {
    switch (message?.action) {
      case 'live-guard-show-highlights': {
        void highlighter
          .show(message.patterns ?? [], { isNormalized: message.isNormalized ?? false })
          .then(() => sendResponse({ ok: true }))
          .catch((err: unknown) =>
            sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
          );
        return true; // async response
      }
      case 'live-guard-clear-highlights': {
        highlighter.clear();
        sendResponse({ ok: true });
        return false;
      }
      case 'live-guard-focus-pattern': {
        highlighter.focus(message.index ?? 0);
        sendResponse({ ok: true });
        return false;
      }
      case 'live-guard-unfocus-pattern': {
        highlighter.unfocus();
        sendResponse({ ok: true });
        return false;
      }
      case 'ping': {
        sendResponse({ ok: true, dph: true });
        return false;
      }
      default:
        return false;
    }
  },
);
