# Dark Pattern Hunter — Full Re-Engineering Migration Matrix

> **Status:** IN PROGRESS
> **Strategy:** Dual-path coexistence (feature flag `DPH_USE_NEW_STACK`), deprecate-first old modules, behavioral improvements allowed where they preserve end-user-visible output.
> **Goal:** Migrate from Midscene-derived inherited architecture to Dark Pattern Hunter-native architecture across 8 new packages, without breaking the existing extension's end-to-end behavior.

## Migration Strategy Summary

1. **Old code stays in place** during migration (deprecated, not deleted).
2. **New packages are built alongside** old ones with completely new interfaces.
3. **Feature flag `DPH_USE_NEW_STACK`** (in `chrome.storage.local`) toggles consumers between old and new paths.
4. **Behavioral equivalence tests** verify critical paths (bbox math, NMS, confidence, dataset exports).
5. **Old modules deleted only after** all consumers migrate and new stack passes regression.

---

## Package Map

### New Packages (Dark Pattern Hunter Native)

| Package | Path | Responsibility | Status |
|---|---|---|---|
| `@darkpatternhunter/domain` | `packages/domain/` | Canonical DPH types: taxonomy, BoundingBox, DetectionConfidence, ScanSession, evidence types, coordinates | 🚧 In Progress |
| `@darkpatternhunter/observation` | `packages/observation/` | Browser observation: screenshot, DOM, temporal, viewport, interaction | 🚧 Pending |
| `@darkpatternhunter/inference` | `packages/inference/` | AI inference: DetectionInferenceService, 9 providers, prompt builder, response parser, bbox normalizer, context sanitizer | 🚧 Pending |
| `@darkpatternhunter/detection` | `packages/detection/` | Scan orchestration: ScanCoordinator, viewport/evidence/interaction/verification coordinators, result merger, confidence evaluator, bbox validator, NMS, temporal cross-check, cross-viewport analyzer | 🚧 Pending |
| `@darkpatternhunter/dataset` | `packages/dataset/` | Dataset contracts: repository, service, schema, verifier, exporters (JSON/JSONL/COCO/YOLO/Darknet/UI-TARS) | 🚧 Pending |
| `@darkpatternhunter/persistence` | `packages/persistence/` | Storage abstraction: IndexedDB + Supabase repositories (dataset, page-context, asset, auth) | 🚧 Pending |
| `@darkpatternhunter/browser` | `packages/browser/` | Chrome extension integration: messaging, highlighting (Shadow DOM) | 🚧 Pending |
| `@darkpatternhunter/configuration` | `packages/configuration/` | DPH env vars + compatibility layer for legacy `MIDSCENE_*` / `DPH_*` vars | 🚧 Pending |

### Legacy Packages (Reference During Migration)

| Package | Path | Status |
|---|---|---|
| `@darkpatternhunter/core` | `packages/core/` | ⚠️ DEPRECATED — Midscene fork (agent, insight, ai-model, prompts) |
| `@darkpatternhunter/shared` | `packages/shared/` | ⚠️ DEPRECATED for DPH-specific code (env, errors, baseDB) — kept for image/extractor utilities during migration |
| `@darkpatternhunter/web` | `packages/web-integration/` | ⚠️ DEPRECATED — Midscene browser automation backends |
| `@darkpatternhunter/visualizer` | `packages/visualizer/` | Kept (used by recorder) |
| `@darkpatternhunter/recorder` | `packages/recorder/` | Kept (recorder is DPH-original) |

---

## File-Level Migration Matrix

### 1. AI / Inference Architecture

| Old File | Old Responsibility | Actual DPH Capability Required | New Module | New Interface | Migration Status |
|---|---|---|---|---|---|
| `packages/core/src/ai-model/service-caller/index.ts` (619 lines) | Generic `callAI()` dispatcher, provider detection, response format, JSON repair, Anthropic conversion | DPH-specific inference service with detection-oriented request/response | `packages/inference/src/inference-service.ts` | `DetectionInferenceService.detect(req): Promise<DetectionResponse>` | 🚧 Pending |
| `packages/core/src/ai-model/common.ts` | VL-mode bbox adaptation (qwen-vl, qwen3-vl, doubao, gemini, ui-tars) | Provider-agnostic bbox normalization with explicit DPH types | `packages/inference/src/parsing/bbox-normalizer.ts` | `normalizeBbox(raw, ctx): BoundingBox` | 🚧 Pending |
| `packages/core/src/ai-model/service-caller/lm-studio-discovery.ts` | LM Studio `/v1/models` discovery | Same (DPH-native) | `packages/inference/src/providers/lmstudio-discovery.ts` | `discoverLMStudioModels(host): Promise<DiscoveredModel[]>` | 🚧 Pending |
| `packages/core/src/ai-model/prompt/llm-planning.ts` | Generic task planning prompt | NOT NEEDED for DPH (replaced by detection prompt) | `packages/inference/src/prompts/detection-prompt.ts` | `buildDetectionPrompt(ctx): PromptPayload` | 🚧 Pending |
| `packages/core/src/ai-model/prompt/extraction.ts` | Generic data extraction prompt | Repurposed for detection (dark pattern taxonomy) | `packages/inference/src/prompts/verification-prompt.ts` | `buildVerificationPrompt(ctx): PromptPayload` | 🚧 Pending |
| `packages/core/src/ai-model/prompt/describe.ts` | Element description prompt (for re-localization) | NOT NEEDED for DPH (no agent loop in production detection) | — | — | N/A |
| `packages/core/src/ai-model/prompt/playwright-generator.ts` | Playwright test code generation | KEPT (recorder uses it) — but will migrate to `@darkpatternhunter/recorder` package | — | — | Deferred |
| `packages/core/src/ai-model/prompt/yaml-generator.ts` | YAML test generation | KEPT (recorder uses it) — but will migrate to `@darkpatternhunter/recorder` package | — | — | Deferred |
| `apps/chrome-extension/src/utils/autoLabeling.ts` (861 lines) | VLM call + bbox validation + NMS + cap (dark-pattern-specific) | Splits into inference (VLM call) + detection (bbox validation, NMS, cap) | `packages/inference/src/inference-service.ts` + `packages/detection/src/validation/bounding-box-validator.ts` + `packages/detection/src/aggregation/non-max-suppression.ts` | see above | 🚧 Pending |
| `apps/chrome-extension/src/utils/analysisEngine.ts` (507 lines) | Legacy single-shot VLM analysis + bilingual prompt | Superseded by new inference + detection flow | `packages/inference/src/prompts/detection-prompt.ts` | see above | 🚧 Pending |
| `apps/chrome-extension/src/utils/aiConfig.ts` | chrome.storage-backed AI config for 3 providers | Moves to `@darkpatternhunter/configuration` | `packages/configuration/src/ai-config.ts` | `getAIConfig(): Promise<DPHAIConfig>` | 🚧 Pending |
| `apps/chrome-extension/src/utils/rateLimiter.ts` | Per-provider rate limiting + exponential backoff | DPH-native rate limiter | `packages/inference/src/rate-limiter.ts` | `executeWithRateLimit(fn, opts): Promise<T>` | 🚧 Pending |

### 2. Agent / Orchestration Architecture

| Old File | Old Responsibility | Actual DPH Capability Required | New Module | New Interface | Migration Status |
|---|---|---|---|---|---|
| `packages/core/src/agent/agent.ts` (1287 lines) | Generic agent with `aiTap`, `aiInput`, `aiAction`, `aiQuery`, etc. | NOT NEEDED for DPH (detection doesn't need tap/input/keyboard actions) | — | — | N/A |
| `packages/core/src/agent/tasks.ts` (1127 lines) | Generic task executor with plan→execute loop | Bounded scan orchestration (6 phases) | `packages/detection/src/orchestration/scan-coordinator.ts` | `ScanCoordinator.runScan(tabId, opts): Promise<ScanResult>` | 🚧 Pending |
| `packages/core/src/agent/task-cache.ts` (371 lines) | YAML file cache for plan/locate | DPH detection cache (in-memory + IndexedDB) | `packages/detection/src/cache/detection-cache.ts` | `DetectionCache.get(key): DetectionResult \| null` | 🚧 Pending |
| `packages/core/src/insight/index.ts` (396 lines) | Insight operations (locate/extract/describe) | NOT NEEDED for DPH (detection uses direct VLM calls) | — | — | N/A |
| `apps/chrome-extension/src/utils/agentAnalysis.ts` (822 lines) | 4-phase agent loop for dataset collection | Becomes `ScanCoordinator` with detection-specific phases | `packages/detection/src/orchestration/scan-coordinator.ts` | see above | 🚧 Pending |
| `apps/chrome-extension/src/extension/live-guard/index.tsx` (884 lines) | 6-phase Live Guard pipeline (UI + logic mixed) | Splits into controller + view + hooks + scan-state + scan-actions + scan-results | `packages/detection/src/orchestration/*` + `apps/chrome-extension/src/extension/live-guard/{LiveGuardController.ts,LiveGuardView.tsx,useLiveGuard.ts,scan-state.ts,scan-actions.ts,scan-results.ts}` | see above | 🚧 Pending |
| `apps/chrome-extension/src/extension/live-guard/scanSession.ts` | Session state engine | `ScanSession` domain object + `ScanStateStore` | `packages/domain/src/scan-session.ts` + `packages/detection/src/orchestration/scan-state-store.ts` | see above | 🚧 Pending |

### 3. Browser Observation Abstraction

| Old File | Old Responsibility | Actual DPH Capability Required | New Module | New Interface | Migration Status |
|---|---|---|---|---|---|
| `packages/web-integration/src/chrome-extension/page.ts` (867 lines) | Full CDP page proxy (mouse, keyboard, scroll, screenshot, etc.) | DPH only needs: screenshot, DOM extract, scroll, dismiss popups, find interactive elements | `packages/observation/src/browser/browser-observer.ts` | `BrowserObserver.observePage(tabId, opts): Promise<PageObservation>` | 🚧 Pending |
| `packages/web-integration/src/chrome-extension/cdpInput.ts` | CDP keyboard input | NOT NEEDED (detection doesn't type) | — | — | N/A |
| `apps/chrome-extension/src/utils/screenshotCapture.ts` | `chrome.debugger` screenshot with `scaleFactor:1` | Same (DPH-native) | `packages/observation/src/screenshot/screenshot-observer.ts` | `ScreenshotObserver.capture(tabId): Promise<Screenshot>` | 🚧 Pending |
| `apps/chrome-extension/src/utils/fullPageCapture.ts` | Scroll-and-stitch full-page capture | DEPRECATED (per-viewport is primary path) | — | — | Mark for deletion |
| `apps/chrome-extension/src/utils/temporalObserver.ts` | MutationObserver for timers/popups | Same (DPH-native) | `packages/observation/src/temporal/temporal-observer.ts` | `TemporalObserver.inject(tabId): Promise<void>; collect(tabId): Promise<TemporalEvidence>` | 🚧 Pending |
| `apps/chrome-extension/src/utils/domEvidenceGrounding.ts` (349 lines) | TreeWalker text search → bbox | Currently dead code; may revive in observation layer | `packages/observation/src/dom/dom-grounding.ts` (if needed) | `groundEvidence(text, screenshot): Promise<BoundingBox[]>` | Evaluate |
| `apps/chrome-extension/src/extension/live-guard/interactionRanker.ts` | DOM-based interaction priority | Becomes `InteractionObserver` | `packages/observation/src/interaction/interaction-observer.ts` | `InteractionObserver.discover(tabId): Promise<InteractionCandidate[]>` | 🚧 Pending |
| `apps/chrome-extension/src/extension/live-guard/diffAnalyzer.ts` | Visual diff for click aftermath | BECOMES `ViewportObserver.diff()` | `packages/observation/src/viewport/viewport-observer.ts` | `ViewportObserver.diff(before, after): Promise<VisualDiff>` | 🚧 Pending |
| `apps/chrome-extension/src/extension/live-guard/guardHighlighter.ts` (918 lines) | Shadow DOM highlighter (content script) | Moves to `@darkpatternhunter/browser` | `packages/browser/src/highlighting/highlighter.ts` | `Highlighter.show(patterns, opts): void; clear(): void; focus(idx): void` | 🚧 Pending |

### 4. Prompt Architecture

| Old File | Old Responsibility | New Module | Migration Status |
|---|---|---|---|
| `packages/core/src/ai-model/prompt/*.ts` (12 templates) | Generic UI-automation prompts | Mostly N/A; Playwright/YAML generators deferred to recorder | Deferred |
| `apps/chrome-extension/src/utils/analysisEngine.ts` (`DARK_PATTERN_PROMPT`) | Bilingual EN/UR detection prompt | `packages/inference/src/prompts/detection-prompt.ts` | 🚧 Pending |
| `apps/chrome-extension/src/utils/autoLabeling.ts` (`AUTO_LABELING_PROMPT`) | Research-grade auto-labeling prompt | `packages/inference/src/prompts/viewport-detection-prompt.ts` | 🚧 Pending |
| `apps/chrome-extension/src/utils/autoLabeling.ts` (DOM-only) | Text-only fallback prompt | `packages/inference/src/prompts/dom-only-detection-prompt.ts` | 🚧 Pending |
| `apps/chrome-extension/src/extension/dataset-collection/index.tsx` (`DARK_PATTERN_PROMPT`) | EN + UR + Roman UR dataset prompt | `packages/inference/src/prompts/dataset-detection-prompt.ts` | 🚧 Pending |
| `apps/chrome-extension/src/extension/live-guard/index.tsx` (Live Guard prompt) | RAG + temporal + flow rules | `packages/inference/src/prompts/live-guard-detection-prompt.ts` | 🚧 Pending |

### 5. Model Configuration

| Old File | Old Responsibility | New Module | Migration Status |
|---|---|---|---|
| `packages/shared/src/env/model-config-manager.ts` | Per-intent model config (VQA, planning, grounding, default) | Simplified to detection-only intents | `packages/configuration/src/model-config.ts` | 🚧 Pending |
| `packages/shared/src/env/decide-model-config.ts` | Provider selection logic | Same logic, DPH-native | `packages/configuration/src/provider-config.ts` | 🚧 Pending |
| `packages/shared/src/env/types.ts` | ~150 env vars (DPH_* + MIDSCENE_*) | DPH-native env vars + compat layer | `packages/configuration/src/env-vars.ts` | 🚧 Pending |
| `packages/shared/src/env/global-config-manager.ts` | Override config | Same | `packages/configuration/src/global-config-manager.ts` | 🚧 Pending |

### 6. Coordinate System

| Old File | Old Responsibility | New Module | Migration Status |
|---|---|---|---|
| `apps/chrome-extension/src/utils/coordinateMapping.ts` | Normalized→DOM conversion | `packages/domain/src/coordinates.ts` + `packages/observation/src/coordinates/conversion.ts` | 🚧 Pending |
| `apps/chrome-extension/src/utils/coordinateUtils.ts` (308 lines) | 5-space conversion + canvas stitching | Split: `packages/domain/src/coordinates.ts` (types) + `packages/observation/src/coordinates/conversion.ts` (conversions) + `packages/observation/src/coordinates/canvas-stitcher.ts` (stitching) | 🚧 Pending |
| `apps/chrome-extension/src/utils/bboxOverlay.ts` | Canvas bbox drawing | `packages/observation/src/coordinates/bbox-renderer.ts` | 🚧 Pending |

### 7. Result Normalization

| Old File | Old Responsibility | New Module | Migration Status |
|---|---|---|---|
| `apps/chrome-extension/src/utils/autoLabeling.ts` (`validateAutoLabel`, `normalizeCategory`, `applyNMS`) | Bbox validation, category normalization, NMS | `packages/detection/src/validation/bounding-box-validator.ts` + `packages/detection/src/aggregation/non-max-suppression.ts` + `packages/detection/src/normalization/category-normalizer.ts` | 🚧 Pending |

### 8. Dataset Contracts

| Old File | Old Responsibility | New Module | Migration Status |
|---|---|---|---|
| `apps/chrome-extension/src/utils/datasetDB.ts` (888 lines) | Dataset entry IndexedDB + 6 export formats | `packages/dataset/src/dataset-service.ts` + `packages/dataset/src/export/*.ts` | 🚧 Pending |
| `apps/chrome-extension/src/utils/cocoYoloExport.ts` (586 lines) | COCO + YOLO exporters | `packages/dataset/src/export/coco.ts` + `packages/dataset/src/export/yolo.ts` | 🚧 Pending |
| `apps/chrome-extension/src/utils/yoloDarknetExport.ts` (376 lines) | YOLO Darknet exporter | `packages/dataset/src/export/darknet.ts` | 🚧 Pending |

### 9. Persistence Abstraction

| Old File | Old Responsibility | New Module | Migration Status |
|---|---|---|---|
| `apps/chrome-extension/src/lib/supabaseClient.ts` | Supabase client singleton | `packages/persistence/src/supabase/supabase-client.ts` | 🚧 Pending |
| `apps/chrome-extension/src/lib/auth.ts` (470 lines) | Auth surface | `packages/persistence/src/supabase/auth-repository.ts` | 🚧 Pending |
| `apps/chrome-extension/src/lib/googleIdentityOAuth.ts` | Google OAuth via `chrome.identity` | `packages/persistence/src/supabase/google-oauth.ts` | 🚧 Pending |
| `apps/chrome-extension/src/utils/datasetSupabaseSync.ts` | Cloud sync | `packages/persistence/src/supabase/dataset-repository.ts` + `packages/persistence/src/supabase/asset-repository.ts` | 🚧 Pending |
| `apps/chrome-extension/src/utils/ragStore.ts` | RAG context store/retrieve | `packages/persistence/src/supabase/page-context-repository.ts` + `packages/persistence/src/indexeddb/rag-fallback-repository.ts` | 🚧 Pending |
| `apps/chrome-extension/src/utils/indexedDB.ts` | Recorder IndexedDB | `packages/persistence/src/indexeddb/recorder-repository.ts` | 🚧 Pending |
| `packages/shared/src/baseDB.ts` | IndexedDB wrapper | `packages/persistence/src/indexeddb/base-repository.ts` | 🚧 Pending |

### 10. Browser Extension / Highlighting

| Old File | Old Responsibility | New Module | Migration Status |
|---|---|---|---|
| `apps/chrome-extension/src/extension/live-guard/guardHighlighter.ts` (918 lines) | Shadow DOM highlighter | `packages/browser/src/highlighting/highlighter.ts` + `packages/browser/src/highlighting/shadow-dom-host.ts` + `packages/browser/src/highlighting/bbox-overlay.ts` + `packages/browser/src/highlighting/scroll-sync.ts` | 🚧 Pending |
| `apps/chrome-extension/src/scripts/worker.ts` (298 lines) | Service worker | `packages/browser/src/messaging/message-router.ts` + `apps/chrome-extension/src/scripts/worker.ts` (thin wrapper) | 🚧 Pending |
| `apps/chrome-extension/src/scripts/event-recorder-bridge.ts` | Recorder content script | KEPT (recorder is DPH-original) | N/A |

### 11. Error System

| Old File | Old Responsibility | New Module | Migration Status |
|---|---|---|---|
| `packages/shared/src/errors/index.ts` | `DarkPatternHunterError` hierarchy | `packages/shared/src/errors/dph-errors.ts` (DPH-native: DetectionError, InferenceError, ObservationError, etc.) | 🚧 Pending |

### 12. Taxonomy

| Old File | Old Responsibility | New Module | Migration Status |
|---|---|---|---|
| `apps/chrome-extension/src/utils/analysisEngine.ts` (`DARK_PATTERN_CATEGORIES`) | 18-category taxonomy (location 1 of 3) | `packages/domain/src/taxonomy/taxonomy.ts` (single source of truth) | 🚧 Pending |
| `apps/chrome-extension/src/utils/autoLabeling.ts` (`DARK_PATTERN_TAXONOMY`) | 18-category taxonomy (location 2 of 3) | Same | 🚧 Pending |
| `dataset-collector/config.py` (`TAXONOMY`) | 18-category taxonomy (location 3 of 3, Python) | Same (TypeScript) + Python imports from generated JSON | 🚧 Pending |

---

## Migration Phases

### Phase A — Foundation (Week 1)

Build the domain, configuration, and shared DPH error packages. No consumer migration yet.

- [ ] `packages/domain/` — taxonomy, BoundingBox, DetectionConfidence, ScanSession, evidence types, coordinates
- [ ] `packages/configuration/` — DPH env vars + compat layer
- [ ] `packages/shared/src/errors/dph-errors.ts` — DPH-native error hierarchy

### Phase B — Inference Layer (Week 2)

Build the inference package with all 9 providers, prompt builders, response parser, bbox normalizer, context sanitizer.

- [ ] `packages/inference/src/inference-service.ts` — `DetectionInferenceService` interface
- [ ] `packages/inference/src/providers/` — 9 provider implementations
- [ ] `packages/inference/src/prompts/` — 4 prompt builders (detection, viewport-detection, dom-only, verification)
- [ ] `packages/inference/src/parsing/` — response parser + bbox normalizer
- [ ] `packages/inference/src/security/` — context sanitizer (DOM sanitization, PII redaction, prompt injection defenses)

### Phase C — Observation Layer (Week 3)

Build the observation package with browser, screenshot, DOM, temporal, viewport, interaction observers.

- [ ] `packages/observation/src/browser/browser-observer.ts`
- [ ] `packages/observation/src/screenshot/screenshot-observer.ts`
- [ ] `packages/observation/src/dom/dom-observer.ts`
- [ ] `packages/observation/src/temporal/temporal-observer.ts`
- [ ] `packages/observation/src/viewport/viewport-observer.ts`
- [ ] `packages/observation/src/interaction/interaction-observer.ts`
- [ ] `packages/observation/src/coordinates/` — conversion + canvas stitcher + bbox renderer

### Phase D — Detection Layer (Week 4)

Build the detection package with scan orchestration, validation, aggregation, verification.

- [ ] `packages/detection/src/orchestration/scan-coordinator.ts`
- [ ] `packages/detection/src/orchestration/viewport-coordinator.ts`
- [ ] `packages/detection/src/orchestration/evidence-coordinator.ts`
- [ ] `packages/detection/src/orchestration/interaction-coordinator.ts`
- [ ] `packages/detection/src/orchestration/verification-coordinator.ts`
- [ ] `packages/detection/src/orchestration/result-merger.ts`
- [ ] `packages/detection/src/validation/bounding-box-validator.ts`
- [ ] `packages/detection/src/aggregation/non-max-suppression.ts`
- [ ] `packages/detection/src/aggregation/temporal-evidence-evaluator.ts`
- [ ] `packages/detection/src/aggregation/cross-viewport-analyzer.ts`
- [ ] `packages/detection/src/normalization/category-normalizer.ts`
- [ ] `packages/detection/src/cache/detection-cache.ts`

### Phase E — Dataset Layer (Week 5)

Build the dataset package with repository, service, schema, verifier, exporters.

- [ ] `packages/dataset/src/dataset-repository.ts`
- [ ] `packages/dataset/src/dataset-service.ts`
- [ ] `packages/dataset/src/dataset-schema.ts`
- [ ] `packages/dataset/src/dataset-verifier.ts`
- [ ] `packages/dataset/src/export/json.ts` + `jsonl.ts` + `coco.ts` + `yolo.ts` + `darknet.ts` + `ui-tars.ts`

### Phase F — Persistence Layer (Week 6)

Build the persistence package with IndexedDB + Supabase repositories.

- [ ] `packages/persistence/src/indexeddb/base-repository.ts`
- [ ] `packages/persistence/src/indexeddb/dataset-repository.ts`
- [ ] `packages/persistence/src/indexeddb/recorder-repository.ts`
- [ ] `packages/persistence/src/indexeddb/rag-fallback-repository.ts`
- [ ] `packages/persistence/src/supabase/supabase-client.ts`
- [ ] `packages/persistence/src/supabase/auth-repository.ts`
- [ ] `packages/persistence/src/supabase/google-oauth.ts`
- [ ] `packages/persistence/src/supabase/dataset-repository.ts`
- [ ] `packages/persistence/src/supabase/asset-repository.ts`
- [ ] `packages/persistence/src/supabase/page-context-repository.ts`

### Phase G — Browser Layer (Week 7)

Build the browser package with messaging and highlighting.

- [ ] `packages/browser/src/messaging/message-router.ts`
- [ ] `packages/browser/src/messaging/message-types.ts`
- [ ] `packages/browser/src/highlighting/highlighter.ts`
- [ ] `packages/browser/src/highlighting/shadow-dom-host.ts`
- [ ] `packages/browser/src/highlighting/bbox-overlay.ts`
- [ ] `packages/browser/src/highlighting/scroll-sync.ts`

### Phase H — Consumer Migration (Week 8)

Migrate the Live Guard UI and Dataset Collection UI to consume the new services via feature flag.

- [ ] `apps/chrome-extension/src/extension/live-guard/LiveGuardController.ts`
- [ ] `apps/chrome-extension/src/extension/live-guard/LiveGuardView.tsx`
- [ ] `apps/chrome-extension/src/extension/live-guard/useLiveGuard.ts`
- [ ] `apps/chrome-extension/src/extension/live-guard/scan-state.ts`
- [ ] `apps/chrome-extension/src/extension/live-guard/scan-actions.ts`
- [ ] `apps/chrome-extension/src/extension/live-guard/scan-results.ts`
- [ ] Feature flag `DPH_USE_NEW_STACK` in chrome.storage.local
- [ ] Dataset Collection UI migrated (deferred to follow-up run if time-constrained)

### Phase I — Tests & Verification (Week 9)

Behavioral equivalence tests for critical paths.

- [ ] Bbox math equivalence (old `validateAutoLabel` vs new `BoundingBoxValidator`)
- [ ] NMS equivalence (old `applyNMS` vs new `NonMaxSuppression`)
- [ ] Confidence scoring equivalence
- [ ] Dataset export equivalence (COCO/YOLO/JSONL)
- [ ] Coordinate conversion equivalence
- [ ] Screenshot capture equivalence (scaleFactor:1 preserved)

### Phase J — Legacy Removal (Week 10)

Delete deprecated old modules after all consumers migrate and tests pass.

- [ ] Delete `packages/core/` (Midscene fork)
- [ ] Delete `packages/web-integration/` (Midscene browser backends)
- [ ] Delete `packages/shared/src/env/` (replaced by `@darkpatternhunter/configuration`)
- [ ] Delete `packages/shared/src/errors/` (replaced by DPH-native errors)
- [ ] Delete old utility files in `apps/chrome-extension/src/utils/` that are fully replaced
- [ ] Search repo for legacy identifiers: `Midscene`, `MIDSCENE`, `midscene`, `Agent`, `TaskExecutor`, `Insight`, `PlanningAction`, `ActionSpace`, `AIActionType`, `MIDSCENE_RUN_DIR`, `MIDSCENE_DEBUG`, `midscenejs.com`
- [ ] Classify each remaining occurrence (license notice / external dep / historical doc / compat layer / obsolete)
- [ ] Remove all obsolete references

---

## Legend

- 🚧 Pending — not started
- 🔄 In Progress — actively being built
- ✅ Done — complete and tested
- ⏸️ Deferred — pushed to follow-up run
- ❌ N/A — not needed for DPH
- 🗑️ Mark for deletion — confirmed dead code
