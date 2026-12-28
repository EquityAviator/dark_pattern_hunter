/**
 * Live Guard — mount point.
 *
 * DPH-native rewrite of the legacy 884-line module. Tracks the active tab,
 * restores highlights when you navigate back to a scanned page, and renders
 * `LiveGuardView` (state via `useLiveGuard`, logic via `LiveGuardController`,
 * detection via `@darkpatternhunter/detection` + `inference` + `observation`).
 */

/// <reference types="chrome" />
import { useEffect, useMemo, useRef, useState } from 'react';
import { LiveGuardController } from './LiveGuardController';
import { LiveGuardView } from './LiveGuardView';
import { useAIReadyState } from '../../hooks/useGlobalAIConfig';

interface ActiveTab {
  id: number | null;
  url: string;
}

export default function LiveGuard({ onOpenSettings }: { readonly onOpenSettings?: () => void } = {}) {
  const controller = useMemo(() => new LiveGuardController(), []);
  const readyState = useAIReadyState();
  const [activeTab, setActiveTab] = useState<ActiveTab>({ id: null, url: '' });
  const lastScannedUrlRef = useRef<string>('');

  // Track the active tab + its URL.
  useEffect(() => {
    let cancelled = false;

    const sync = (tabId: number) => {
      chrome.tabs.get(tabId, (tab) => {
        if (cancelled || chrome.runtime.lastError || !tab) return;
        setActiveTab({ id: tab.id ?? null, url: tab.url ?? '' });
      });
    };

    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (cancelled || !tab?.id) return;
      setActiveTab({ id: tab.id, url: tab.url ?? '' });
    });

    const onActivated = (info: chrome.tabs.TabActiveInfo) => sync(info.tabId);
    const onUpdated = (tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
      if (changeInfo.status !== 'complete') return;
      setActiveTab((prev) => {
        if (prev.id !== tabId) return prev;
        // Navigated (or reloaded) in the watched tab: overlays are gone with
        // the old document — try to restore the last scan for the new URL.
        void controller.clearHighlights(tabId);
        const url = prev.url;
        if (url && url !== lastScannedUrlRef.current) {
          void controller.restoreLastScan(tabId, url);
        }
        return prev;
      });
    };
    const onUrlChanged = (tabId: number, changeInfo: chrome.tabs.TabChangeInfo, tab: chrome.tabs.Tab) => {
      if (changeInfo.url && tab.active) {
        setActiveTab((prev) => (prev.id === tabId ? { id: tabId, url: changeInfo.url! } : prev));
      }
    };

    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onUpdated.addListener(onUrlChanged);
    return () => {
      cancelled = true;
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onUpdated.removeListener(onUrlChanged);
    };
  }, [controller]);

  // Remember which URL the latest scan covered (for restore decisions).
  useEffect(() => {
    const session = controller.getCurrentSession();
    if (session?.completed) {
      lastScannedUrlRef.current = session.url;
    }
  }, [controller, activeTab.url]);

  return (
    <LiveGuardView
      controller={controller}
      tabId={activeTab.id}
      url={activeTab.url}
      readyState={readyState}
      onOpenSettings={onOpenSettings}
    />
  );
}
