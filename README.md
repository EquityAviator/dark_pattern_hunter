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

<p align="center">
  <img src="docs/assets/ui-highlights.png" width="760" alt="A sample shop page with five dark patterns outlined by the extension">
</p>

| Live Guard | Dataset Collection | AI settings |
|---|---|---|
| <img src="docs/assets/ui-live-guard.png" width="270" alt="Live Guard listing five detected patterns with severity, confidence and advice"> | <img src="docs/assets/ui-dataset.png" width="270" alt="Dataset Collection with statistics, batch processing and export buttons"> | <img src="docs/assets/ui-settings.png" width="270" alt="AI settings with OpenAI, OpenRouter and LM Studio choices"> |

<sub>Screens from the current build. The shop page and its findings are sample data, not a measured detection result.</sub>

**Contents:** [What's new](#whats-new) · [Features](#features) · [How a scan works](#how-a-scan-works) · [The 18 categories](#the-18-categories) · [Fine-tuned model and results](#fine-tuned-model-and-results) · [Architecture](#architecture) · [Getting started](#getting-started) · [Project status](#project-status) · [Documentation](#documentation)

A visual overview for non-developers is in [`docs/index.html`](./docs/index.html): download or clone the repo and open it in a browser.

---

## What's new

The project was re-engineered from an inherited agent framework into its own stack:

- **Eight focused packages** replace the old framework, with one shared definition of the 18 categories.
- **Live Guard was rewritten** into a separate controller, state hook and view.
- **Page text is sanitized** before it reaches the model: scripts and event handlers are stripped, and emails, phone numbers, card numbers and tokens are masked. Screenshots are not masked.
- **Fewer false or duplicate findings:** overlapping boxes are suppressed per viewport, and findings confirmed over time or across viewports gain confidence.
- **Reasoning models work**, including recovery of truncated answers.
- **271 unit tests** cover six of the eight packages.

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

## How a scan works

```mermaid
flowchart LR
  A[Stabilize page] --> B[Capture viewports<br/>screenshots + DOM]
  B --> C[Vision-language model<br/>detects per viewport]
  C --> D[Click a few suspicious<br/>elements and re-check]
  D --> E[Filter, de-duplicate,<br/>adjust confidence]
  E --> F[Highlights on page<br/>+ counter-measures]
```

| | Live Guard | Coordinator default |
|---|---|---|
| Viewports captured | up to 4 | up to 6 |
| Elements clicked | up to 3 | up to 5 |
| Minimum confidence | 0.7 | 0.5 |

Findings seen again in a nearby viewport gain 0.10, and urgency or nagging findings backed by observed page changes gain 0.05.

## The 18 categories

| | | |
|---|---|---|
| Nagging | Scarcity & Popularity | FOMO / Urgency |
| Reference Pricing | Disguised Ads | False Hierarchy |
| Interface Interference | Misdirection | Hard To Close |
| Obstruction | Bundling | Sneaking |
| Hidden Information | Subscription Trap | Roach Motel |
| Confirmshaming | Forced Registration | Gamification Pressure |

Each has a definition, detection hints and a counter-measure in [`packages/domain/src/taxonomy`](./packages/domain/src/taxonomy/index.ts).

## Fine-tuned model and results

Alongside the extension, the team fine-tuned **Gemma 3 4B** (`google/gemma-3-4b-it`) with QLoRA to classify a page screenshot as `clean` or `dark_pattern`.

| Split | Samples | Clean | Dark pattern |
|---|---|---|---|
| Train | 723 | 396 | 327 |
| Validation | 90 | 56 | 34 |
| Test | 91 | 56 | 35 |

Training: LoRA rank 16, alpha 32, dropout 0.05, 1 epoch, learning rate 2e-4.

| Evaluation | Accuracy | Macro-F1 | Weighted-F1 | F1 clean | F1 dark pattern |
|---|---|---|---|---|---|
| 15 test samples | 0.7333 | 0.7000 | 0.7200 | 0.8000 | 0.6000 |
| 5 test samples | 0.8000 | 0.7619 | 0.7810 | 0.8571 | 0.6667 |

> **These are preliminary.** They cover only 5 and 15 of the 91 test samples. The full-test evaluation in logit mode, the protocol chosen for the thesis, has not been recorded yet. They measure the binary classifier, not the extension's 18-category detection.

Training code, data and weights are kept out of git because of their size. Details: [research notes](./docs/RESEARCH-FINETUNE-DATASET-MODEL.md) · [training report](./docs/TRAINING-OUTPUT-REPORT.md) · [exporting Gemma for LM Studio](./model/README_GEMMA_EXPORT.md).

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
model/                       Gemma download + GGUF export scripts (weights not in git)
supabase/migrations/         SQL for auth + dataset cloud sync
docs/                        Overview page, guides, research & project history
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

> **Sign-in matters here:** the AI settings are shown only to signed-in `user`
> or `admin` accounts, and Dataset Collection only to `admin`. Guests see Live
> Guard, so set up Supabase (step 1) if you need to change the model. The panel
> offers OpenAI, OpenRouter and LM Studio; other providers are available to the
> CLI and the inference package.

**Where data goes:** screenshots and sanitized page text go to the model you
choose, which stays on your machine with LM Studio. Live Guard also keeps the
page address, a short text excerpt and its findings in the browser, and sends
them to your Supabase project if one is configured.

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

## Project status

| Area | State |
|---|---|
| Extension, inference and detection packages | Working; 271 unit tests pass |
| `browser` and `persistence` packages | In use, no unit tests yet |
| Gemma fine-tuning | Adapters trained; full-test evaluation pending |
| End-to-end detection accuracy across 18 categories | Not measured yet |

## Documentation

- [`docs/README.md`](./docs/README.md) — index of every document
- [`PROJECT_README.md`](./docs/project/PROJECT_README.md) — full project documentation
- [`docs/reengineering/`](./docs/reengineering/) — new-stack migration matrix, status & worklog
- [`docs/DOM-GROUNDING-ARCHITECTURE.md`](./docs/DOM-GROUNDING-ARCHITECTURE.md) — DOM evidence grounding design
- [`docs/RESEARCH-FINETUNE-DATASET-MODEL.md`](./docs/RESEARCH-FINETUNE-DATASET-MODEL.md) · [`TRAINING-OUTPUT-REPORT.md`](./docs/TRAINING-OUTPUT-REPORT.md) — fine-tuning research
- [`FULL_WEBSITE_CRAWLER_GUIDE.md`](./docs/guides/FULL_WEBSITE_CRAWLER_GUIDE.md) · [`CRAWLER_IMPROVEMENTS.md`](./docs/guides/CRAWLER_IMPROVEMENTS.md) — crawling
- [`DARK_PATTERN_TYPE_ANALYSIS.md`](./docs/research/DARK_PATTERN_TYPE_ANALYSIS.md) — taxonomy research
- [`DATASET_MODULE_TECHNICAL_ANALYSIS.md`](./docs/research/DATASET_MODULE_TECHNICAL_ANALYSIS.md) — dataset module
- [`REBUILD_EXTENSION_GUIDE.md`](./docs/guides/REBUILD_EXTENSION_GUIDE.md) — rebuild workflow
- [`MODEL_COMPARISON_AND_SYSTEM_ANALYSIS.md`](./docs/research/MODEL_COMPARISON_AND_SYSTEM_ANALYSIS.md) — GPT-4o vs UI-TARS
- [`PROGRESS_REPORT.md`](./docs/project/PROGRESS_REPORT.md) · [`NEXT_STEPS_ACTION_PLAN.md`](./docs/project/NEXT_STEPS_ACTION_PLAN.md) · [`FINAL_OUTPUT_AND_DELIVERABLES.md`](./docs/project/FINAL_OUTPUT_AND_DELIVERABLES.md) — project history

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for setup, commit rules and where each kind of change belongs.

## License

MIT — see [LICENSE](./LICENSE).
