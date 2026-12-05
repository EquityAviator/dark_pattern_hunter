# Dark Pattern Hunter 🕵️

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)
[![Chrome MV3](https://img.shields.io/badge/platform-Chrome%20MV3-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![VLM](https://img.shields.io/badge/inference-VLM%20%2B%20reasoning--salvage-8A2BE2?style=flat-square)](#thinking-models--reasoning-support)
**AI-powered detection of UI dark patterns on real websites** — a Chrome
extension plus a self-contained vision-language inference stack. Built as a
Final Year Project focused on Pakistani e-commerce & news sites, with
English/اردو UI and a labeled-dataset pipeline for model fine-tuning.

Detects **18 categories** of dark patterns (Nagging, FOMO/Urgency,
Misleading, Hard to Close, Sneaking, Deceptive Layout, Confirm-shaming, …)
from **screenshots + DOM context** using any vision-language model — local
(LM Studio, vLLM) or cloud (OpenAI, Anthropic, Azure, Google, Doubao, …).

<!-- TODO: record a 15s GIF of Live Guard flagging a pattern on a real page and embed here:
<p align="center"><img src="docs/assets/demo.gif" width="640" alt="Live Guard detecting dark patterns in real time"></p>
-->

---

## Features

| Module | What it does |
|---|---|
| **Live Guard** | Real-time scanning of the active tab; highlights detected patterns directly on the page with severity-colored overlays, per-category education ("counter-measures") and scan timeline. |
| **Dataset Collection** | Multi-viewport page scans → auto-labels (bbox + evidence + confidence) → human review UI (BboxEditor) → export as **COCO / YOLO** datasets → optional Supabase cloud sync. |
| **CLI Collector** | Headless Playwright crawler (`pnpm collect`) that scans site lists and writes verified dataset JSON. |
| **Multi-model** | One Settings panel for local & cloud providers; per-role models (detection / verification / observation); confidence-threshold filtering; RAG memory of previously scanned pages. |
| **Reasoning-model support** | Thinking models (Qwen3.5, R1 distills, …) are first-class: see [below](#thinking-models--reasoning-support). |
| **Auth** | Supabase email + Google sign-in; role-gated modules. |

## Thinking models / reasoning support

Chain-of-thought models often spend the whole response budget on reasoning
and get truncated before writing the JSON answer. The pipeline handles this
instead of suppressing thinking:

1. **Headroom** — local providers get an 8192-token completion budget.
2. **Auto-escalation** — if a response is still truncated mid-thought, the
   inference service retries once with doubled tokens (cap 16384).
3. **Salvage** — models frequently *draft the final JSON inside their
   thinking*; the parser scans the thinking text backwards for JSON drafts,
   repairs truncated structures (`jsonrepair`), and recovers the answer.
4. **Block stripping** — `<think>` / `<thinking>` / `<reasoning>` blocks are
   removed from answers, including stray tags left behind by chat templates.

## Architecture

A pnpm + nx monorepo. The extension imports **only** the DPH-native packages
below — no third-party agent frameworks.

```
apps/
  chrome-extension/        Manifest V3 side-panel app (rsbuild + React + antd)
    src/extension/         popup · settings · live-guard · dataset-collection
    src/scripts/           worker.ts (background) · guard-highlighter.ts (content script)
    src/utils/             agentAnalysis facade · ragStore · exports · Supabase sync
packages/
  domain/                  Pure types + 18-category taxonomy (zero deps)
  configuration/           Env-var registry, model config, logger
  inference/               Provider adapters (OpenAI/Azure/Anthropic/…), prompt
                           builders, response parsing (+ reasoning salvage)
  detection/               ScanCoordinator: viewport loops, NMS, verification
  observation/             CDP-based page observation (screenshots, DOM, a11y)
  browser/                 DOM bbox resolution + on-page highlight rendering
  dataset/                 Dataset schema, versioning, COCO/YOLO transforms
  persistence/             IndexedDB manager (drop-in storage layer)
scripts/
  collect-dark-patterns.mjs  Headless CLI collector (Playwright + inference stack)
dataset-collector/           Experimental Python collector pipeline
supabase/migrations/         SQL for auth + dataset cloud sync
docs/                        Design & research documents (see Documentation)
```

## Requirements

- **Node.js ≥ 18.19**, **pnpm 9.3** (`corepack enable`)
- Chrome ≥ 114 (side-panel API)
- A vision-language model, e.g.:
  - **LM Studio** serving `qwen3.5-4b` (or any VLM) at `http://localhost:1234`
    — set the model's **context length ≥ 8192** for thinking mode
  - or any OpenAI-compatible / cloud API key

## Getting started

```bash
pnpm install          # installs + builds all workspace packages (prepare hook)
pnpm build            # nx run-many --target=build
```

### 1. Supabase (optional — login & cloud sync)

Create `apps/chrome-extension/.env` (gitignored):

```ini
REACT_APP_SUPABASE_URL=https://<project-ref>.supabase.co
REACT_APP_SUPABASE_PUBLISHABLE_DEFAULT_KEY=sb_publishable_...
REACT_APP_ENABLE_DATASET_CLOUD_SYNC=false
```

Apply `supabase/migrations/*.sql` to your project and enable the Google OAuth
provider if you want sign-in with Google.

### 2. Load the extension

```bash
pnpm --filter chrome-extension exec npx rsbuild build
```

Open `chrome://extensions` → **Load unpacked** → select
`apps/chrome-extension/dist`. Click the toolbar icon to open the side panel.

### 3. Configure a model

In the side panel: **Settings → AI Model** → choose provider
(`LM Studio` for local, or a cloud provider + key) → Save.
Local hosts are normalized automatically (`http://localhost:1234` →
`…/v1`). Then open any site and start **Live Guard**, or run a
**Dataset Collection** scan.

### 4. CLI dataset collection (optional)

```bash
cp env.example .env      # set DPH_AI_PROVIDER / model / key
pnpm collect             # headless scan → dataset-collector/data/verified/
pnpm collect:visible     # same, with a visible browser window
```

## Configuration reference

All runtime knobs (providers, scan limits, confidence thresholds, token
budget, debug flags) are documented with defaults in
[`env.example`](./env.example). Extension-side model config lives in the
Settings panel and persists to `chrome.storage`.

## Development

| Command | Purpose |
|---|---|
| `pnpm build` | Build every package + extension |
| `pnpm test` | Run all unit tests (vitest via nx) |
| `pnpm dev` | Watch-mode builds for all packages |
| `pnpm lint` | Biome check + autofix |
| `pnpm --filter "@darkpatternhunter/inference" test` | Test one package |
| `pnpm --filter chrome-extension exec npx rsbuild build` | Rebuild the extension bundle |

After changing a package the extension consumes, rebuild that package and
then the extension, and reload it at `chrome://extensions`.

## Documentation

- [`PROJECT_README.md`](./PROJECT_README.md) — full project documentation
- [`docs/reengineering/`](./docs/reengineering/) — new-stack migration matrix, status & worklog
- [`docs/DOM-GROUNDING-ARCHITECTURE.md`](./docs/DOM-GROUNDING-ARCHITECTURE.md) — DOM evidence grounding design
- [`docs/RESEARCH-FINETUNE-DATASET-MODEL.md`](./docs/RESEARCH-FINETUNE-DATASET-MODEL.md) · [`TRAINING-OUTPUT-REPORT.md`](./docs/TRAINING-OUTPUT-REPORT.md) — fine-tuning research
- [`FULL_WEBSITE_CRAWLER_GUIDE.md`](./FULL_WEBSITE_CRAWLER_GUIDE.md) · [`CRAWLER_IMPROVEMENTS.md`](./CRAWLER_IMPROVEMENTS.md) — crawling
- [`DARK_PATTERN_TYPE_ANALYSIS.md`](./DARK_PATTERN_TYPE_ANALYSIS.md) — taxonomy research
- [`DATASET_MODULE_TECHNICAL_ANALYSIS.md`](./DATASET_MODULE_TECHNICAL_ANALYSIS.md) — dataset module
- [`REBUILD_EXTENSION_GUIDE.md`](./REBUILD_EXTENSION_GUIDE.md) — rebuild workflow

## License

MIT — see [LICENSE](./LICENSE).
