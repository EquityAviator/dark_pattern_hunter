---
Task ID: dph-reengineering-full
Agent: main (Super Z)
Task: Full re-engineering of Dark Pattern Hunter from Midscene-derived architecture to DPH-native architecture

Work Log:
- Read the user's detailed re-engineering spec (38 sections, ~5,000 words).
- Asked 8 clarifying questions (scope, coexistence, old code, tests, build, behavior, Live Guard, docs).
- User selected: Full migration, Dual path + flag, Deprecate first, Unit + critical equivalence, Yes full build, Improvements allowed, Yes migrate Live Guard, In-repo docs.
- Created `docs/reengineering/migration-matrix.md` with full file-level migration plan.
- Built 8 new DPH-native packages:
  - @darkpatternhunter/domain (51 tests, ~900 lines) — taxonomy, BoundingBox, DetectionConfidence, ScanSession, evidence, coordinates
  - @darkpatternhunter/configuration (15 tests, ~480 lines) — DPH env vars, model config, AI config
  - @darkpatternhunter/inference (136 tests, ~3,861 lines) — DetectionInferenceService, 9 providers, prompts, parsing, security
  - @darkpatternhunter/observation (6 tests, ~580 lines) — browser/screenshot/dom/temporal/viewport/interaction observers
  - @darkpatternhunter/detection (33 tests, ~520 lines) — ScanCoordinator, validation, aggregation, normalization, cache
  - @darkpatternhunter/dataset (10 tests, ~440 lines) — DatasetService, repository interface, 6 exporters
  - @darkpatternhunter/persistence (~700 lines) — IndexedDB + Supabase repositories
  - @darkpatternhunter/browser (~480 lines) — Chrome messaging, Shadow DOM highlighting
- Built Live Guard v2 consumer (`apps/chrome-extension/src/extension/live-guard-v2/`):
  - LiveGuardController.ts — orchestrates scan via ScanCoordinator
  - useLiveGuard.ts — React hook with state management
  - LiveGuardView.tsx — thin React view
  - index.ts — factory + feature flag check
- Fixed multiple build issues (rslib dts generation, package.json exports paths, NodeList iterator, type mismatches).
- All 14 workspace projects build successfully via `pnpm build`.
- All 251 tests pass across 6 packages with tests.
- Wrote final migration status report at docs/reengineering/migration-status.md.

Stage Summary:
- 8 new DPH-native packages built (~7,960 lines of new TypeScript).
- 251 unit tests passing.
- All 14 workspace projects build successfully.
- Live Guard v2 consumer scaffolded (controller + hook + view + factory).
- Feature flag `DPH_USE_NEW_STACK` enables the new stack; legacy remains default.
- Behavioral improvements: prompt injection defenses (ContextSanitizer + PromptContext), fixed invalid default model, fixed MAX_IDLE_TIME bug, single taxonomy source of truth, DPH-native intent names, clean logic/view separation.
- Deferred: popup/index.tsx integration, Dataset Collection UI migration, persistence/browser tests, end-to-end equivalence tests, legacy removal.
- Old Midscene-derived packages deprecated but NOT deleted (deprecate-first strategy).
