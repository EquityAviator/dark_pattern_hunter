# @darkpatternhunter/observation

Dark Pattern Hunter browser observation layer.

Provides evidence-collection primitives for dark pattern detection:

- **Screenshot observer** — `captureTabScreenshot(tabId)` via `chrome.debugger` with `scaleFactor:1`.
- **DOM observer** — `extractDOM`, `extractTruncatedDOM`, `getViewportMeta`, `lockViewportWidth`, `dismissPopups`, `scrollTo`, `scrollToY`.
- **Temporal observer** — `injectTemporalObserver`, `collectTemporalEvidence` (MutationObserver for ticking timers and nagging popups).
- **Viewport observer** — `scanViewports` (multi-viewport capture with dedup), `captureViewportAt`, `computeVisualDiff`.
- **Interaction observer** — `discoverInteractiveElements` (find clickable elements with HIGH/MEDIUM/LOW priority), `clickElement`.
- **Browser observer** — `observePage` (high-level entry combining all of the above).

## Migration target

Replaces:

- `apps/chrome-extension/src/utils/screenshotCapture.ts`
- `apps/chrome-extension/src/utils/temporalObserver.ts`
- `apps/chrome-extension/src/utils/fullPageCapture.ts`
- `apps/chrome-extension/src/extension/live-guard/interactionRanker.ts`
- `apps/chrome-extension/src/extension/live-guard/diffAnalyzer.ts`
- Inline `chrome.scripting.executeScript` calls in `agentAnalysis.ts` and `live-guard/index.tsx`

## Usage

```ts
import { observePage } from '@darkpatternhunter/observation';

const observation = await observePage(tabId, url, {
  maxViewports: 6,
  collectTemporal: true,
  discoverInteractions: true,
});
// observation.viewportCaptures, observation.temporalEvidence, observation.interactionCandidates
```

## License

MIT
