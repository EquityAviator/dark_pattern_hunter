/**
 * @darkpatternhunter/observation — Interaction observer (discovers clickable elements).
 *
 * Migration target: replaces `apps/chrome-extension/src/extension/live-guard/interactionRanker.ts`.
 *
 * Behavioral parity:
 *   - Same HIGH/MEDIUM/LOW keyword sets.
 *   - Same `discoverInteractiveElementsInTab` DOM scan logic.
 *   - Same priority scoring.
 */

import type { InteractionCandidate } from '@darkpatternhunter/domain';

/** High-priority keywords (checkout, pricing, etc.). */
export const HIGH_KEYWORDS = [
  'price', 'checkout', 'subscribe', 'cancel', 'unsubscribe',
  'terms', 'privacy', 'hidden', 'fine print', 'billing',
  'recurring', 'auto-renew', 'total', 'subtotal', 'tax', 'shipping',
] as const;

/** Medium-priority keywords (see more, expand, etc.). */
export const MEDIUM_KEYWORDS = [
  'see more', 'show more', 'view all', 'expand', 'learn more',
  'compare', 'upgrade', 'premium', 'offer', 'deal', 'discount', 'coupon',
] as const;

/** Low-priority keywords (about, contact, etc.). */
export const LOW_KEYWORDS = [
  'about', 'contact', 'help', 'faq', 'support', 'blog', 'careers', 'press', 'social',
] as const;

/**
 * Discover interactive elements in a tab.
 *
 * Behaviorally equivalent: legacy `discoverInteractiveElementsInTab` in interactionRanker.ts.
 */
export async function discoverInteractiveElements(
  tabId: number,
  maxResults: number = 15,
): Promise<InteractionCandidate[]> {
  if (typeof chrome === 'undefined' || !chrome.scripting) {
    return [];
  }
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: (highKw: readonly string[], medKw: readonly string[], lowKw: readonly string[], max: number) => {
      const candidates: Array<{
        selector: string;
        description: string;
        priority: 'high' | 'medium' | 'low';
        bbox: [number, number, number, number];
        scrollY: number;
      }> = [];

      const elements = Array.from(document.querySelectorAll<HTMLElement>(
        'button, a, [role="button"], details > summary, [onclick], [data-action]',
      ));

      for (const el of elements) {
        if (candidates.length >= max) break;
        const text = (el.innerText || el.getAttribute('aria-label') || '').trim();
        if (!text || text.length > 80) continue;

        const rect = el.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 10) continue;

        const lowerText = text.toLowerCase();
        let priority: 'high' | 'medium' | 'low' = 'low';

        if (highKw.some((k) => lowerText.includes(k))) {
          priority = 'high';
        } else if (medKw.some((k) => lowerText.includes(k))) {
          priority = 'medium';
        } else if (lowKw.some((k) => lowerText.includes(k))) {
          priority = 'low';
        } else {
          continue; // Skip elements without any matching keyword.
        }

        // Build a selector.
        let selector = '';
        if (el.id) {
          selector = `#${el.id}`;
        } else if (el.className && typeof el.className === 'string') {
          selector = `.${el.className.split(/\s+/).filter(Boolean).slice(0, 2).join('.')}`;
        } else {
          selector = el.tagName.toLowerCase();
        }

        // Scroll offset that puts the element in the upper third of the
        // viewport — where the "after click" screenshot is taken. (The page
        // scroll at discovery time is unrelated to where the element is.)
        const docTop = rect.top + window.scrollY;
        candidates.push({
          selector,
          description: text,
          priority,
          bbox: [rect.left, docTop, rect.width, rect.height],
          scrollY: Math.max(0, Math.round(docTop - window.innerHeight / 3)),
        });
      }

      // Sort by priority (high → medium → low) then by scrollY.
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      candidates.sort((a, b) => {
        const p = priorityOrder[a.priority] - priorityOrder[b.priority];
        if (p !== 0) return p;
        return a.scrollY - b.scrollY;
      });

      return candidates;
    },
    args: [HIGH_KEYWORDS, MEDIUM_KEYWORDS, LOW_KEYWORDS, maxResults],
  });

  const rawResults = (results?.[0]?.result ?? []) as Array<{
    selector: string;
    description: string;
    priority: 'high' | 'medium' | 'low';
    bbox: [number, number, number, number];
    scrollY: number;
  }>;

  // Convert raw `[x, y, w, h]` tuples to BoundingBox objects.
  return rawResults.map((r) => ({
    selector: r.selector,
    description: r.description,
    priority: r.priority,
    bbox: {
      x: r.bbox[0],
      y: r.bbox[1],
      width: r.bbox[2],
      height: r.bbox[3],
      source: 'dom' as const,
    },
    scrollY: r.scrollY,
  }));
}

/**
 * Click an element in a tab by selector.
 *
 * Behaviorally equivalent: legacy `clickElement(tabId, element)`.
 */
export async function clickElement(tabId: number, selector: string): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.scripting) return false;
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: (sel: string) => {
      const el = document.querySelector<HTMLElement>(sel);
      if (!el) return false;
      el.click();
      return true;
    },
    args: [selector],
  });
  return (results?.[0]?.result as boolean) ?? false;
}
