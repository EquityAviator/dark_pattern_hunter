/**
 * @darkpatternhunter/observation — Temporal observer (MutationObserver for timers/popups).
 *
 * Migration target: replaces `apps/chrome-extension/src/utils/temporalObserver.ts`.
 *
 * Behavioral parity:
 *   - MutationObserver on `document.body` with `childList, subtree, characterData`.
 *   - Tracks ticking timers (text nodes that change ≥3 times).
 *   - Tracks nagging popups (elements removed → re-added, matched by id/className).
 *   - Exposes getters on `window.__dph_*`.
 *   - Anti-double-injection via `window.__dph_temporal_observer_active` flag.
 *
 * This module exports:
 *   - `injectTemporalObserver(tabId)` — injects the observer into the page.
 *   - `collectTemporalEvidence(tabId)` — retrieves the structured evidence.
 *   - `TEMPORAL_OBSERVER_INJECTION_SCRIPT` — the raw injection script (for content-script use).
 */

import type { TemporalEvidence } from '@darkpatternhunter/domain';

/**
 * Inject the temporal observer into a tab.
 *
 * Behaviorally equivalent: legacy `chrome.scripting.executeScript({target:{tabId}, func: injectTemporalObserver})`.
 *
 * The observer runs in the page's main world (via `chrome.scripting`).
 * It sets `window.__dph_temporal_observer_active = true` to prevent double-injection.
 */
export async function injectTemporalObserver(tabId: number): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.scripting) return;
  await chrome.scripting.executeScript({
    target: { tabId },
    func: temporalObserverInjectionScript,
  });
}

/**
 * Collect the structured temporal evidence from a tab.
 *
 * Behaviorally equivalent: legacy `chrome.scripting.executeScript({target:{tabId}, func: () => window.__dph_getTemporalContextStructured()})`.
 */
export async function collectTemporalEvidence(tabId: number): Promise<TemporalEvidence | null> {
  if (typeof chrome === 'undefined' || !chrome.scripting) return null;
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const getter = (window as unknown as { __dph_getTemporalContextStructured?: () => unknown })
        .__dph_getTemporalContextStructured;
      return getter ? getter() : null;
    },
  });
  const result = results?.[0]?.result;
  if (!result) return null;
  // The injection script reports bboxes as [x, y, width, height] tuples
  // (structured-clone friendly); normalize them into domain BoundingBox
  // objects so downstream IoU/overlap math works on {x,y,width,height}.
  const raw = result as {
    kind: 'temporal';
    collectedAt: string;
    observedDurationMs: number;
    tickingTimers?: ReadonlyArray<{ bbox: readonly [number, number, number, number]; text: string; changeCount: number }>;
    naggingPopups?: ReadonlyArray<{ bbox: readonly [number, number, number, number]; text: string; occurrences: number }>;
  };
  const toBox = (b: readonly [number, number, number, number]) => ({
    x: b[0], y: b[1], width: b[2], height: b[3], source: 'dom' as const,
  });
  const evidence: TemporalEvidence = {
    kind: 'temporal',
    collectedAt: raw.collectedAt ?? new Date().toISOString(),
    observedDurationMs: raw.observedDurationMs ?? 0,
    tickingTimers: (raw.tickingTimers ?? []).map((t) => ({ ...t, bbox: toBox(t.bbox) })),
    naggingPopups: (raw.naggingPopups ?? []).map((p) => ({ ...p, bbox: toBox(p.bbox) })),
  };
  return evidence;
}

/**
 * The raw injection script (used by content scripts that need to inject without `chrome.scripting`).
 */
export const TEMPORAL_OBSERVER_INJECTION_SCRIPT = temporalObserverInjectionScript.toString();

/**
 * The actual injection function — runs in the page's main world.
 *
 * Behaviorally equivalent: legacy `injectTemporalObserver` function body.
 */
function temporalObserverInjectionScript(): void {
  const w = window as unknown as {
    __dph_temporal_observer_active?: boolean;
    __dph_getTemporalContext?: () => string;
    __dph_getTemporalContextStructured?: () => unknown;
  };

  if (w.__dph_temporal_observer_active) return;
  w.__dph_temporal_observer_active = true;

  const tickingTimers: Array<{
    bbox: [number, number, number, number];
    text: string;
    changeCount: number;
  }> = [];
  const naggingPopups: Array<{
    bbox: [number, number, number, number];
    text: string;
    occurrences: number;
  }> = [];
  const textChangeCounts = new Map<Node, number>();
  const removedElements = new Map<string, { el: Element; count: number }>();
  const startTime = Date.now();

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      // Character data changes → potential ticking timers.
      if (mutation.type === 'characterData') {
        const node = mutation.target;
        const count = (textChangeCounts.get(node) ?? 0) + 1;
        textChangeCounts.set(node, count);
        if (count >= 3) {
          const parent = node.parentElement;
          if (parent) {
            const rect = parent.getBoundingClientRect();
            if (rect.width >= 20 && rect.height >= 10) {
              const text = (parent.innerText || '').substring(0, 50);
              const existing = tickingTimers.find((t) => t.text === text);
              if (existing) {
                existing.changeCount = count;
              } else {
                tickingTimers.push({
                  bbox: [rect.left, rect.top + window.scrollY, rect.width, rect.height],
                  text,
                  changeCount: count,
                });
              }
            }
          }
        }
      }
      // Removed nodes → potential nagging popups.
      if (mutation.type === 'childList') {
        for (const node of Array.from(mutation.removedNodes)) {
          if (node instanceof Element) {
            const key = node.id || node.className || node.tagName;
            const existing = removedElements.get(key);
            if (existing) {
              existing.count++;
            } else {
              removedElements.set(key, { el: node, count: 1 });
            }
          }
        }
        // Re-added nodes → confirm nagging popup.
        for (const node of Array.from(mutation.addedNodes)) {
          if (node instanceof Element) {
            const key = node.id || node.className || node.tagName;
            const removed = removedElements.get(key);
            if (removed && removed.count > 0) {
              const rect = node.getBoundingClientRect();
              if (rect.width >= 50 && rect.height >= 50) {
                const text = ((node as HTMLElement).innerText || '').substring(0, 100);
                const existing = naggingPopups.find((p) => p.text === text);
                if (existing) {
                  existing.occurrences++;
                } else {
                  naggingPopups.push({
                    bbox: [rect.left, rect.top + window.scrollY, rect.width, rect.height],
                    text,
                    occurrences: 2,
                  });
                }
              }
            }
          }
        }
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  w.__dph_getTemporalContext = () => {
    const duration = Date.now() - startTime;
    const timerTexts = tickingTimers.map((t) => `"${t.text}" (${t.changeCount} changes)`).join(', ');
    const popupTexts = naggingPopups.map((p) => `"${p.text}" (${p.occurrences} occurrences)`).join(', ');
    return `Observed for ${duration}ms. Ticking timers: ${timerTexts || 'none'}. Nagging popups: ${popupTexts || 'none'}.`;
  };

  w.__dph_getTemporalContextStructured = () => ({
    kind: 'temporal' as const,
    collectedAt: new Date().toISOString(),
    tickingTimers,
    naggingPopups,
    observedDurationMs: Date.now() - startTime,
  });
}
