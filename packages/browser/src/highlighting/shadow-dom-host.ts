/**
 * @darkpatternhunter/browser — Shadow DOM host for highlight overlays.
 *
 * Migration target: replaces `initShadowDOM()` in guardHighlighter.ts.
 */

const SHADOW_HOST_ID = 'live-guard-shadow-host';

/**
 * The Shadow DOM host element + its shadow root.
 */
export interface ShadowDOMHost {
  readonly element: HTMLElement;
  readonly shadowRoot: ShadowRoot;
  clear(): void;
}

/**
 * Ensure the Shadow DOM host exists in the document.
 *
 * Behaviorally equivalent: legacy `initShadowDOM()` (idempotent — returns existing if present).
 */
export function ensureShadowDOM(): ShadowDOMHost {
  const existing = document.getElementById(SHADOW_HOST_ID) as HTMLElement | null;
  if (existing && existing.shadowRoot) {
    return makeHost(existing);
  }

  const element = document.createElement('div');
  element.id = SHADOW_HOST_ID;
  // Keep the journey agent's DOM indexer (browser-use tree) out of our overlays.
  element.dataset.pageAgentIgnore = 'true';
  element.dataset.browserUseIgnore = 'true';
  element.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:999999;pointer-events:none;';
  document.documentElement.appendChild(element);

  const shadowRoot = element.attachShadow({ mode: 'open' });

  // Inject highlight styles.
  const style = document.createElement('style');
  style.textContent = HIGHLIGHT_STYLES;
  shadowRoot.appendChild(style);

  return makeHost(element);
}

function makeHost(element: HTMLElement): ShadowDOMHost {
  const shadowRoot = element.shadowRoot!;
  return {
    element,
    shadowRoot,
    clear() {
      // Remove all highlight children (keep the <style>).
      const children = Array.from(shadowRoot.children).filter((c) => c.tagName !== 'STYLE');
      for (const child of children) {
        shadowRoot.removeChild(child);
      }
    },
  };
}

const HIGHLIGHT_STYLES = `
  .dph-highlight {
    position: fixed;
    border: 2px solid;
    border-radius: 4px;
    pointer-events: auto;
    cursor: pointer;
    transition: box-shadow 0.2s, transform 0.2s;
    box-sizing: border-box;
  }
  .dph-highlight:hover {
    box-shadow: 0 0 0 4px rgba(255, 255, 0, 0.3);
    transform: scale(1.02);
  }
  .dph-highlight.dph-focus {
    box-shadow: 0 0 0 6px rgba(255, 255, 0, 0.5);
    z-index: 1000000;
  }
  .dph-badge {
    position: absolute;
    top: -20px;
    left: 0;
    padding: 2px 6px;
    border-radius: 3px;
    font-size: 11px;
    font-family: sans-serif;
    color: white;
    white-space: nowrap;
  }
  .dph-tooltip {
    position: absolute;
    top: 100%;
    left: 0;
    margin-top: 4px;
    padding: 6px 10px;
    background: rgba(0, 0, 0, 0.85);
    color: white;
    font-size: 12px;
    font-family: sans-serif;
    border-radius: 4px;
    max-width: 300px;
    pointer-events: none;
    display: none;
    z-index: 1000001;
  }
  .dph-highlight:hover .dph-tooltip {
    display: block;
  }
  .dph-focus-mask {
    position: fixed;
    background: rgba(0, 0, 0, 0.4);
    pointer-events: none;
    z-index: 999998;
  }
`;
