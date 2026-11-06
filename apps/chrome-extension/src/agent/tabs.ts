/** Tab helpers shared by the side panel and the service worker (no heavy imports). */
import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller';

export function waitForTabComplete(tabId: number, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error('page load timed out'));
    }, timeoutMs);
    const listener = (id: number, info: chrome.tabs.TabChangeInfo) => {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
  });
}

/**
 * Evidence snapshot of any tab: the page-controller content script runs on
 * every page. Sent straight to the tab, so it works from the side panel and
 * from the service worker (which cannot message its own proxy).
 */
export async function snapshotOf(tabId: number): Promise<EvidenceSnapshot | null> {
  const res = await chrome.tabs
    .sendMessage(tabId, { type: 'PAGE_CONTROL', action: 'get_evidence_snapshot', payload: [] })
    .catch(() => null);
  return res && typeof res === 'object' && 'textBlocks' in res ? (res as EvidenceSnapshot) : null;
}
