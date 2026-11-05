# Upstream tracking — Page Agent

Vendored from [alibaba/page-agent](https://github.com/alibaba/page-agent) (MIT; see
`THIRD_PARTY_NOTICES.md` at the repo root).

- **Base:** upstream commit `9eb6b6646500264d9034dd466a4270cb9fc1ef1e` (v1.12.4, 2026-09-06),
  **plus** the local working-copy changes present on 2026-11-03 in `packages/llms`
  (Anthropic Messages protocol: `AnthropicClient.ts`, `chatCompletion.ts`, protocol option
  in `types.ts` / `index.ts`). Their tests passed before vendoring
  (llms 79, core 23, page-controller 4).

## What came from where

| Here | Upstream |
|---|---|
| `packages/page-controller/src/**` | `packages/page-controller/src/**` |
| `packages/agent/src/core/**` | `packages/core/src/**` |
| `packages/agent/src/llms/**` | `packages/llms/src/**` (minus `models.live.test.ts`) |
| `apps/chrome-extension/src/agent/{TabsController,RemotePageController,tabTools,MultiPageAgent}*.ts`, `system_prompt.md` | `packages/extension/src/agent/*` |

Not taken: `packages/ui`, `packages/website`, `packages/mcp`, the hub, `main-world.ts`,
the page-JS extension API / auth token, `constants.ts` (demo endpoints).

## Dark Pattern Hunter changes to vendored files

- **Imports:** `@page-agent/llms` → relative `../llms`; `@page-agent/page-controller` and
  `@page-agent/core` → `@darkpatternhunter/page-controller` / `@darkpatternhunter/agent`.
- **page-controller/PageController.ts:** static `SimulatorMask` import (IIFE content script
  can't load lazy chunks); `getEvidenceSnapshot()` and `describeElement()` added.
- **page-controller/evidence.ts:** new (evidence snapshot for instruments / DOM-grounded boxes; Phase 4 adds `textBlocks`, visible text runs with page rects). `PageController.ts` also re-exports the `EvidenceTextBlock` type.
- **page-controller/mask:** CSS modules + SVG files replaced by runtime-injected `styles.ts`
  (the IIFE build drops CSS modules); class names prefixed `dph-pa-`.
- **page-controller/env.d.ts, agent/core/env.d.ts:** own asset declarations (no `vite/client`).
- **extension/RemotePageController.content.ts:** capture handshake (`capture_prepare` /
  `capture_done`), `get_evidence_snapshot`, `describe_element`; `execute_javascript` removed.
- **extension/RemotePageController.ts:** matching agent-side methods.
- **extension/MultiPageAgent.ts:** honours a caller `customSystemPrompt` (compact journey prompt); merges caller `customTools`, chains caller hooks,
  `navigationGuard`, exposes `tabsController` / `remotePageController`.
- **extension/tabTools.ts:** `navigationGuard` on `open_new_tab`.
- **extension/TabsController.ts:** tab-group title; `TabMeta.status` casts for older
  `@types/chrome`.
- **agent/core/PageAgentCore.ts + types.ts:** `reviewDone` hook (a refused `done` becomes an
  observation and the loop continues); `maxHistorySteps` option (only the last N
  steps go into `<agent_history>`), for small local context windows.
- **agent/llms/chatCompletion.ts:** `assertResponseOk` reads every provider's error shape
  (LM Studio's `{error:"..."}` string, OpenRouter `metadata.raw`, Gemini arrays, `detail`),
  maps context-overflow 400s to `CONTEXT_LENGTH` and other 4xx to the new non-retryable
  `BAD_REQUEST` (upstream retried them as `UNKNOWN`).
- **agent/llms/utils.ts, OpenAIClient.ts, AnthropicClient.ts:** request bodies go through
  `toRequestJson`, which replaces lone UTF-16 surrogates (page text cut mid-emoji) that
  strict servers reject with a bare 400.

- **llms/utils.ts `modelPatch` (unchanged, overridden):** upstream sends `enable_thinking: false`
  for every Qwen request; Journey mode drops it for local servers (`keepThinking`) so small
  reasoning models keep thinking, with a per-step thinking-off fallback.

- **page-agent `packages/extension/src/lib/providers.ts`:** provider catalog adapted into
  `packages/configuration/src/providers.ts`. Its Demo endpoint was dropped. The catalog was
  extended with Chinese and other vendors and with local servers, and each entry gained
  discovery, rate-limit and setup data. Model listing was rewritten as
  `packages/inference/src/discovery/`.
- **agent/journey/llm-config.ts:** maps by `protocol` / `isLocalModel`, not by provider
  name. The LM Studio-only `resolveContextTokens` was replaced by inference
  `fetchContextTokens` plus `effectiveContextTokens`.

New (not upstream): `packages/agent/src/journey/**`, `apps/chrome-extension/src/agent/JourneyRunner.ts`,
`apps/chrome-extension/src/agent/journeyPostProcess.ts`, `apps/chrome-extension/src/extension/journey/**`.

## Updating from upstream

Diff the upstream directories above against the base commit, re-apply the list of changes,
run `pnpm --filter @darkpatternhunter/page-controller test` and
`pnpm --filter @darkpatternhunter/agent test`, then build the extension.
