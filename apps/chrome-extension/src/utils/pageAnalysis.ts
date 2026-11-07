/**
 * One page → one Dataset Collection entry.
 *
 * Shared by "Analyze Current Page", the URL batch and the collection queue
 * (Phase 7), so every collected page is built the same way: the phased agent
 * loop (scan every viewport → vision → interact → re-analyse), then one entry
 * with every viewport screenshot and its labels.
 */
import { getActiveModelConfig } from '@darkpatternhunter/configuration';

import { agentPatternsToAutoLabels, runAgentLoop } from './agentAnalysis';
import { filterByConfidence } from './autoLabeling';
import type { DatasetEntry } from './datasetDB';
import { getSiteName, isPakistaniEcommerceSite } from './pakistaniSites';
import { captureTabScreenshot } from './screenshotCapture';

/** Wait until the tab's document is complete, then 2 s more for client-rendered content. */
export function waitForPageLoad(
  tabId: number,
  maxWait = 10_000,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    let resolved = false;
    const checkReady = async () => {
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId },
          func: () => document.readyState,
        });
        if (results[0]?.result === 'complete') {
          if (resolved) return;
          resolved = true;
          await new Promise((r) => setTimeout(r, 2000));
          resolve();
          return;
        }
        if (Date.now() - startTime > maxWait) {
          reject(new Error('Page load timeout'));
          return;
        }
        setTimeout(checkReady, 500);
      } catch (error) {
        reject(error);
      }
    };
    void checkReady();
  });
}

/** Screenshot, DOM and page metadata of a tab. */
export async function capturePageData(tabId: number) {
  const tab = await chrome.tabs.get(tabId);
  if (
    !tab.url ||
    tab.url.startsWith('chrome://') ||
    tab.url.startsWith('chrome-extension://')
  ) {
    throw new Error('Cannot capture Chrome internal pages');
  }
  await waitForPageLoad(tabId);
  const screenshot = await captureTabScreenshot(tabId);
  const domResults = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => document.documentElement.outerHTML,
  });
  const dom = domResults[0]?.result || '';
  if (!dom) throw new Error('Failed to capture DOM');
  const viewportResults = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => ({
      width: window.innerWidth || document.documentElement.clientWidth,
      height: window.innerHeight || document.documentElement.clientHeight,
    }),
  });
  const viewport = viewportResults[0]?.result || { width: 1920, height: 1080 };
  return {
    screenshot,
    dom,
    metadata: {
      pageTitle: tab.title || undefined,
      viewport,
      userAgent: navigator.userAgent,
    },
    url: tab.url,
  };
}

export interface PageAnalysisResult {
  entry: DatasetEntry;
  /** Labels at ≥ 0.8 / 0.5–0.8 confidence (for the "review?" prompt). */
  high: number;
  medium: number;
  scanViewports: number;
  interactViewports: number;
}

/** Analyse the page open in a tab and build its dataset entry (not stored). */
export async function analyzeTabToEntry(
  tabId: number,
  onProgress: (msg: string) => void = () => undefined,
): Promise<PageAnalysisResult> {
  const modelConfig = await getActiveModelConfig();
  if (!modelConfig?.modelName) throw new Error('AI model not configured');

  const agentResult = await runAgentLoop(tabId, onProgress);
  const autoLabels = await agentPatternsToAutoLabels(agentResult.patterns);
  const {
    screenshot: fallbackShot,
    dom,
    metadata,
    url,
  } = await capturePageData(tabId);
  const screenshot = agentResult.viewports[0]?.screenshot ?? fallbackShot;
  const confidence = filterByConfidence(autoLabels);
  const isPakistaniSite = isPakistaniEcommerceSite(url);
  const siteName = getSiteName(url);

  const entry: DatasetEntry = {
    id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
    url,
    timestamp: Date.now(),
    screenshot,
    dom: dom.substring(0, 10000),
    auto_labels: autoLabels,
    verified_labels: undefined,
    status: autoLabels.length > 0 ? 'auto' : 'raw',
    patterns: [],
    viewport_screenshots: agentResult.viewports.map((v) => ({
      screenshot: v.screenshot,
      patterns: v.patterns,
      viewportWidth: v.viewportWidth,
      viewportHeight: v.viewportHeight,
      scrollY: v.scrollY,
      devicePixelRatio: v.devicePixelRatio,
      stepLabel: v.stepLabel,
      phase: v.phase,
    })),
    temporal_context: agentResult.temporalContext ?? undefined,
    summary: {
      total_patterns: autoLabels.length,
      prevalence_score:
        autoLabels.length > 0 ? confidence.high.length / autoLabels.length : 0,
      primary_categories: [...new Set(autoLabels.map((l) => l.category))].slice(
        0,
        3,
      ),
    },
    metadata: {
      ...metadata,
      researchContext: {
        isPakistaniEcommerce: isPakistaniSite,
        siteName: siteName || undefined,
        modelUsed: modelConfig.modelName,
        analysisVersion: '4.0', // phased human-like agent loop
      },
      agentLoop: {
        steps: agentResult.agentSteps,
        screenshotCount: agentResult.screenshotCount,
        viewportCount: agentResult.viewports.length,
        usedVision: agentResult.usedVision,
      },
    },
  };
  return {
    entry,
    high: confidence.high.length,
    medium: confidence.medium.length,
    scanViewports: agentResult.viewports.filter((v) => v.phase === 'scan')
      .length,
    interactViewports: agentResult.viewports.filter(
      (v) => v.phase === 'interact',
    ).length,
  };
}
