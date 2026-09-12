# @darkpatternhunter/browser

Dark Pattern Hunter browser integration: Chrome messaging + Shadow DOM highlighting.

## Modules

### Messaging

- `MessageRouter` — service-worker message routing.
- `sendToServiceWorker(message)` — side panel → SW.
- `sendToContentScript(tabId, message)` — side panel → content script.
- `ServiceWorkerMessage`, `ContentScriptMessage` — typed message unions.

### Highlighting

- `Highlighter` class — `show(detections)`, `clear()`, `focus(index)`, `unfocus()`.
- `SEVERITY_COLORS` — severity → color map.
- `ensureShadowDOM()` — Shadow DOM host setup (z-index 999999, pointer-events:none).
- `createHighlightOverlay()` — bbox → DOM element mapping with smart snap.
- `attachScrollResizeSync()` — keeps highlights aligned during scroll/resize.

## Migration target

Replaces:

- `apps/chrome-extension/src/scripts/worker.ts` (message routing)
- `apps/chrome-extension/src/extension/live-guard/guardHighlighter.ts` (918 lines)

## License

MIT
