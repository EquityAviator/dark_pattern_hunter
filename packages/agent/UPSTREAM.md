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
- **page-controller/evidence.ts:** new (evidence snapshot for instruments / DOM-grounded boxes).
- **page-controller/mask:** CSS modules + SVG files replaced by runtime-injected `styles.ts`
  (the IIFE build drops CSS modules); class names prefixed `dph-pa-`.
- **page-controller/env.d.ts, agent/core/env.d.ts:** own asset declarations (no `vite/client`).
- **extension/RemotePageController.content.ts:** capture handshake (`capture_prepare` /
  `capture_done`), `get_evidence_snapshot`, `describe_element`; `execute_javascript` removed.
- **extension/RemotePageController.ts:** matching agent-side methods.
- **extension/MultiPageAgent.ts:** merges caller `customTools`, chains caller hooks,
  `navigationGuard`, exposes `tabsController` / `remotePageController`.
- **extension/tabTools.ts:** `navigationGuard` on `open_new_tab`.
- **extension/TabsController.ts:** tab-group title; `TabMeta.status` casts for older
  `@types/chrome`.

New (not upstream): `packages/agent/src/journey/**`, `apps/chrome-extension/src/agent/JourneyRunner.ts`,
`apps/chrome-extension/src/extension/journey/JourneyPanel.tsx`.

## Updating from upstream

Diff the upstream directories above against the base commit, re-apply the list of changes,
run `pnpm --filter @darkpatternhunter/page-controller test` and
`pnpm --filter @darkpatternhunter/agent test`, then build the extension.
