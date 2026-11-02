/**
 * @darkpatternhunter/observation — DOM observer.
 *
 * Migration target: replaces the inline `chrome.scripting.executeScript`
 * DOM extraction in `apps/chrome-extension/src/utils/agentAnalysis.ts`
 * and `dataset-collection/index.tsx`.
 *
 * Behavioral parity:
 *   - `document.documentElement.outerHTML` for full DOM.
 *   - Truncation to 2000-6000 chars depending on consumer.
 *   - `getViewportMeta` returns the same shape as legacy.
 */

import type { ViewportMetadata } from '@darkpatternhunter/domain';

/**
 * Extract the full DOM HTML from a tab.
 *
 * Behaviorally equivalent: legacy `chrome.scripting.executeScript({func: () => document.documentElement.outerHTML})`.
 */
export async function extractDOM(tabId: number): Promise<string> {
  if (typeof chrome === 'undefined' || !chrome.scripting) {
    throw new Error('chrome.scripting API not available');
  }
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => document.documentElement.outerHTML,
  });
  if (!results || results.length === 0) {
    throw new Error(`Failed to extract DOM from tab ${tabId}`);
  }
  return String(results[0].result ?? '');
}

/**
 * Extract a compact, content-focused DOM excerpt from a tab.
 *
 * Truncating raw `outerHTML` spends the whole budget on `<head>` (scripts,
 * styles, meta tags). Instead this clones `<body>` in the page, drops
 * non-content elements and noisy attributes, collapses whitespace, and only
 * then truncates — so the excerpt holds visible page content.
 *
 * @param tabId - The Chrome tab ID.
 * @param maxChars - Maximum characters to return (default 6000).
 * @returns Truncated, content-focused DOM HTML.
 */
export async function extractTruncatedDOM(tabId: number, maxChars: number = 6000): Promise<string> {
  if (typeof chrome === 'undefined' || !chrome.scripting) {
    throw new Error('chrome.scripting API not available');
  }
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: (limit: number) => {
      const body = document.body;
      if (!body) return '';
      const clone = body.cloneNode(true) as HTMLElement;
      // Reflect live form state (pre-ticked boxes are Bundling evidence).
      // Done before any removal so live/clone element order still matches.
      const liveInputs = body.querySelectorAll<HTMLInputElement>('input[type="checkbox"], input[type="radio"]');
      const clonedInputs = clone.querySelectorAll<HTMLInputElement>('input[type="checkbox"], input[type="radio"]');
      liveInputs.forEach((input, i) => {
        if (input.checked) clonedInputs[i]?.setAttribute('checked', '');
      });
      clone
        .querySelectorAll('script, style, noscript, template, iframe, svg, canvas, link, meta, object, embed')
        .forEach((el) => el.remove());
      // Drop comments.
      const walker = document.createTreeWalker(clone, NodeFilter.SHOW_COMMENT);
      const comments: Node[] = [];
      while (walker.nextNode()) comments.push(walker.currentNode);
      comments.forEach((c) => c.parentNode?.removeChild(c));
      // Keep only attributes that carry meaning for dark-pattern evidence.
      const keep = /^(id|class|role|aria-[\w-]+|alt|title|type|name|value|checked|selected|disabled|href|placeholder|for)$/i;
      clone.querySelectorAll('*').forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          if (!keep.test(attr.name)) el.removeAttribute(attr.name);
        }
      });
      return clone.outerHTML.replace(/\s+/g, ' ').substring(0, limit);
    },
    args: [maxChars],
  });
  if (!results || results.length === 0) {
    throw new Error(`Failed to extract DOM from tab ${tabId}`);
  }
  return String(results[0].result ?? '');
}

/**
 * Get viewport metadata from a tab.
 *
 * Behaviorally equivalent: legacy `getViewportMeta(tabId)` in agentAnalysis.ts.
 */
export async function getViewportMeta(tabId: number): Promise<ViewportMetadata> {
  if (typeof chrome === 'undefined' || !chrome.scripting) {
    throw new Error('chrome.scripting API not available');
  }
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => ({
      width: window.innerWidth,
      height: window.innerHeight,
      scrollY: window.scrollY,
      scrollHeight: Math.max(
        document.body?.scrollHeight ?? 0,
        document.body?.offsetHeight ?? 0,
        document.documentElement.clientHeight ?? 0,
        document.documentElement.scrollHeight ?? 0,
        document.documentElement.offsetHeight ?? 0,
      ),
      devicePixelRatio: window.devicePixelRatio,
    }),
  });
  if (!results || results.length === 0) {
    throw new Error(`Failed to get viewport meta from tab ${tabId}`);
  }
  return results[0].result as ViewportMetadata;
}

/**
 * Lock the viewport width by injecting a `<style>` tag.
 *
 * Behaviorally equivalent: legacy `lockViewportWidth(tabId)` in agentAnalysis.ts.
 *
 * This is critical: the side panel shrinks `window.innerWidth`, which would
 * cause VLM bboxes to be mapped to a narrower viewport than the screenshot.
 * Locking to 1280px ensures the page renders at a consistent width.
 */
export async function lockViewportWidth(tabId: number, width: number = 1280): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.scripting) return;
  await chrome.scripting.executeScript({
    target: { tabId },
    func: (targetWidth: number) => {
      const existing = document.getElementById('__dph_viewport_lock__');
      if (existing) existing.remove();
      const style = document.createElement('style');
      style.id = '__dph_viewport_lock__';
      style.textContent = `
        html, body { min-width: ${targetWidth}px !important; }
        html { zoom: 1 !important; }
      `;
      document.head.appendChild(style);
    },
    args: [width],
  });
}

/**
 * Remove the viewport width lock.
 */
export async function unlockViewportWidth(tabId: number): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.scripting) return;
  await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const existing = document.getElementById('__dph_viewport_lock__');
      if (existing) existing.remove();
    },
  });
}

/**
 * Dismiss common popups (cookie banners, modals, etc.) by clicking close buttons.
 *
 * Behaviorally equivalent: legacy `dismissPopups(tabId)` in agentAnalysis.ts.
 */
export async function dismissPopups(tabId: number): Promise<number> {
  if (typeof chrome === 'undefined' || !chrome.scripting) return 0;
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const selectors = [
        '[data-testid*="close" i]',
        '[aria-label*="close" i]',
        '[aria-label*="dismiss" i]',
        '.cookie-accept',
        '#cookie-accept',
        '.popup-close',
        '.modal-close',
        '.banner-close',
        '.dismiss',
        'button[class*="close" i]',
      ];
      let clicked = 0;
      for (const sel of selectors) {
        const els = document.querySelectorAll<HTMLElement>(sel);
        for (const el of Array.from(els)) {
          try {
            el.click();
            clicked++;
          } catch {
            // ignore
          }
        }
      }
      return clicked;
    },
  });
  return (results?.[0]?.result as number) ?? 0;
}

/**
 * Scroll the tab to a specific position.
 *
 * Behaviorally equivalent: legacy `scrollTo(tabId, 'top'|'down')`.
 */
export async function scrollTo(tabId: number, direction: 'top' | 'down'): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.scripting) return;
  await chrome.scripting.executeScript({
    target: { tabId },
    func: (dir: 'top' | 'down') => {
      if (dir === 'top') {
        window.scrollTo({ top: 0, behavior: 'instant' });
      } else {
        const current = window.scrollY;
        const target = current + window.innerHeight * 0.9;
        window.scrollTo({ top: target, behavior: 'instant' });
      }
    },
    args: [direction],
  });
}

/**
 * Scroll the tab to a specific Y position.
 *
 * Behaviorally equivalent: legacy `scrollToY(tabId, scrollY)`.
 */
export async function scrollToY(tabId: number, scrollY: number): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.scripting) return;
  await chrome.scripting.executeScript({
    target: { tabId },
    func: (y: number) => window.scrollTo({ top: y, behavior: 'instant' }),
    args: [scrollY],
  });
}
