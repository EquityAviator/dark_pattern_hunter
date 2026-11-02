/**
 * Screenshot Capture Utility
 * Thin data-URL wrapper over `@darkpatternhunter/observation`'s capture, which
 * uses the Debugger API (no activeTab invocation needed) and falls back to
 * `captureVisibleTab`.
 */

import { captureTabScreenshot as captureObservedScreenshot } from '@darkpatternhunter/observation';

/**
 * Capture a screenshot of a tab.
 * @param tabId - Tab ID to capture from
 * @returns Screenshot data URL (PNG)
 */
export async function captureTabScreenshot(tabId: number): Promise<string> {
  const shot = await captureObservedScreenshot(tabId);
  return `data:image/png;base64,${shot.data}`;
}
