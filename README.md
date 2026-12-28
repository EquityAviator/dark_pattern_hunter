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

Detects **19 categories** of dark patterns (Nagging, FOMO/Urgency,
Misleading, Hard to Close, Sneaking, Deceptive Layout, Confirm-shaming, …)
from **screenshots + DOM context** using any vision-language model — local
(LM Studio, vLLM) or cloud (OpenAI, Anthropic, Azure, Google, Doubao, …).
**Journey mode** also follows a whole flow, such as a checkout or a cancellation, to find patterns
that no single page can show.

<!-- TODO: record a 15s GIF of Live Guard flagging a pattern on a real page and embed here:
<p align="center"><img src="docs/assets/demo.gif" width="640" alt="Live Guard detecting dark patterns in real time"></p>
-->

<p align="center">
  <img src="docs/assets/panel-highlights.png" width="760" alt="A lab shop product page with a crossed-out price, a timer, stock claims, a combo-only offer and faint small print outlined by the extension">
</p>

| Live Guard | Journey mode | Dataset overview |
|---|---|---|
| <img src="docs/assets/panel-live-guard.png" width="270" alt="Live Guard listing five detected patterns with severity and confidence"> | <img src="docs/assets/panel-journey.png" width="270" alt="Journey mode with the purchase funnel script and the categories it checks"> | <img src="docs/assets/panel-overview.png" width="270" alt="Dataset overview with page and pattern counts, distribution and findings"> |

| Collect | Review | Export |
|---|---|---|
| <img src="docs/assets/panel-collect.png" width="270" alt="Collect screen with batch, crawl and a resumable queue"> | <img src="docs/assets/panel-review.png" width="270" alt="Review screen with accept, reject and edit box controls for each label"> | <img src="docs/assets/panel-exports.png" width="270" alt="Export screen with a release package and eight other formats"> |

| Research tools | AI settings |
|---|---|
| <img src="docs/assets/panel-research.png" width="270" alt="Research tools with price watch and evaluation"> | <img src="docs/assets/panel-settings-ai.png" width="270" alt="AI settings with cloud and local providers"> |

<sub>Real scans of the project's own <a href="#evaluation">evaluation lab</a>, an invented shop with planted patterns. Dataset, Review, Export and Research tools need an admin account.</sub>

<details>
<summary>Earlier interface (before the December 2026 redesign)</summary>

<p align="center">
  <img src="docs/assets/ui-highlights.png" width="760" alt="A sample shop page with five dark patterns outlined by the extension">
</p>

| Live Guard | Dataset Collection | AI settings |
|---|---|---|
| <img src="docs/assets/ui-live-guard.png" width="270" alt="Live Guard listing five detected patterns with severity, confidence and advice"> | <img src="docs/assets/ui-dataset.png" width="270" alt="Dataset Collection with statistics, batch processing and export buttons"> | <img src="docs/assets/ui-settings.png" width="270" alt="AI settings with OpenAI, OpenRouter and LM Studio choices"> |

<sub>Screens from the current build. The shop page and its findings are sample data, not a measured detection result.</sub>

</details>

**Contents:** [What's new](#whats-new) · [Features](#features) · [How a scan works](#how-a-scan-works) · [Journey mode](#journey-mode) · [The 19 categories](#the-19-categories) · [Fine-tuned model and results](#fine-tuned-model-and-results) · [Evaluation](#evaluation) · [Model comparison](#model-comparison) · [Architecture](#architecture) · [Getting started](#getting-started) · [Project status](#project-status) · [Documentation](#documentation)

A visual overview for non-developers is in [`docs/index.html`](./docs/index.html): download or clone the repo and open it in a browser.

---

## What's new

**December 2026**

- **Journey mode (beta):** an agent walks a shop's flow and compares pages, to catch drip pricing, sneaked items and hard cancellations.
- **Numbered-element detection:** the model must point to a numbered element on the page, and a verifier checks each claim before it is reported.
- **Redesigned side panel** with separate screens for overview, collecting, review, export and research tools.
- **Taxonomy 2.0:** *Preselection* is new, and *Forced Registration* is now *Forced Action*. Old labels still load.
- **49 AI providers** in one settings screen, with model discovery and any custom OpenAI-compatible address.
- **Dataset tools:** resumable collection queue, duplicate handling, coverage dashboard, keyboard review and a release package with a datasheet.
- **Price watch** records prices over time, to show when a "was" price is fake.
- **Evaluation lab:** a local shop with planted patterns in English, Urdu and Roman Urdu, used to measure everything below.

**Earlier: the new stack**

The project was re-engineered from an inherited agent framework into its own stack:

- **Eight focused packages** replace the old framework, with one shared definition of the categories.
- **Live Guard was rewritten** into a separate controller, state hook and view.
- **Page text is sanitized** before it reaches the model: scripts and event handlers are stripped, and emails, phone numbers, card numbers and tokens are masked. Screenshots are not masked.
- **Fewer false or duplicate findings:** overlapping boxes are suppressed per viewport, and findings confirmed over time or across viewports gain confidence.
- **Reasoning models work**, including recovery of truncated answers.
- **Unit tests** covered six of the eight packages then (271 tests). There are now 615 unit tests.

## Features

| Module | What it does |
|---|---|
| **Live Guard** | Real-time scanning of the active tab; highlights detected patterns directly on the page with severity-colored overlays, per-category education ("counter-measures") and scan timeline. |
| **Dataset Collection** | Multi-viewport page scans → auto-labels (bbox + evidence + confidence) → human review UI (BboxEditor) → export as **COCO / YOLO** datasets → optional Supabase cloud sync. |
| **Journey mode (beta)** | Follows a multi-page flow with a guarded agent, keeps a price ledger and cart comparison, and reports patterns backed by measured evidence. |
| **Research tools** | Price watch, lab evaluation, gold-set scoring and an audit of saved journeys. |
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

In **Dataset Collection**, single-page analysis numbers the page's relevant elements, asks the model which numbers match a pattern, then verifies each answer against the page. The earlier whole-screenshot method is still available for comparison.

## Journey mode

Some patterns only show across several pages: a fee that first appears at payment, or a cancel button hidden behind three screens. Journey mode opens the pages in order and measures what changes.

```mermaid
flowchart LR
  A[Pick a script] --> B[Agent opens<br/>the next page]
  B --> C[Capture evidence<br/>prices, cart, forms, pop-ups]
  C --> D{Flow finished?}
  D -- no --> B
  D -- yes --> E[Compare pages<br/>+ optional vision check]
  E --> F[Findings with proof]
```

| Script | Follows | Looks for |
|---|---|---|
| J1 | Purchase funnel | Drip pricing, sneaking, preselection |
| J4 | Sign-up and trial | Forced action, preselection, subscription terms |
| J5 | Cancellation and account deletion | Roach motel, obstruction |
| J6 | Browsing session | Nagging, hard-to-close pop-ups |
| J7 | Spin-to-win, coins and coupons | Gamification pressure |

The agent stops before any order, payment or submission, and a guard refuses clicks on the lures it is looking for. Details: [`docs/journey-mode.md`](./docs/journey-mode.md).

## The 19 categories

| | | |
|---|---|---|
| Nagging | Scarcity & Popularity | FOMO / Urgency |
| Reference Pricing | Disguised Ads | False Hierarchy |
| Interface Interference | Misdirection | Hard To Close |
| Obstruction | Bundling | Sneaking |
| Hidden Information | Subscription Trap | Roach Motel |
| Confirmshaming | Forced Action | Gamification Pressure |
| Preselection | | |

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

## Evaluation

Real shops don't tell you which countdown is fake, so accuracy is measured on the project's own **evaluation lab**: an invented shop with planted patterns and known answers, in English, Urdu and Roman Urdu.

| What was measured | Lab version | Precision | Recall | F1 |
|---|---|---|---|---|
| Journey mode: rule-based checks + vision, scripted navigation | Development | 1.00 | 0.93 | 0.96 |
| Rule-based checks only, scripted navigation, 90 runs | Held-out | 1.00 | 0.57 | 0.73 |
| Rule-based checks only, agent navigating by itself, 30 runs | Held-out | — | — | 0.69 |

In the 30 agent runs, no lure was taken and no order, sign-up or cancellation reached the shop.

> **How to read this.** The development lab was used while building the detector, so 0.96 is an upper bound. The held-out lab was not, and scores are lower. Accuracy on real shops has **not been measured yet**: those captures and their hand labels are still to do.

Method, limits and commands: [`docs/evaluation.md`](./docs/evaluation.md) · [`docs/evaluation-protocol.md`](./docs/evaluation-protocol.md).

## Model comparison

Eight vision models scanned the same 19 lab pages through the real extension, with both analysis methods.

| Model | Screenshot F1 | Numbered elements F1 (two runs) | Median reply |
|---|---|---|---|
| Qwen 3.8 27B | 0.63 | 0.37 / 0.34 | 6.6 s |
| Gemma 4 31B | 0.63 | 0.53 / 0.55 | 6.2 s |
| Muse Glimmer 30B | 0.62 | 0.24 / 0.30 | 14.7 s |
| GLM 5.3 Flash | 0.59 | 0.43 / 0.39 | 13.9 s |
| DeepSeek 4.1 Flash (1214) | 0.59 | 0.53 / 0.52 | 5.1 s |
| Qwen 3.6 27B | 0.58 | 0.55 / 0.56 | 5.0 s |
| MiMo 2.6 Flash | 0.57 | 0.55 / 0.58 | 3.5 s |
| Qwen 3.6 35B | 0.57 | 0.56 / 0.59 | 3.3 s |

**Gemma 4 31B** is the recommended choice for the screenshot method: it ties for the best score with the fewest false alarms (5). With numbered elements, the current default, **Qwen 3.6 35B** did best. Neither flagged the honest shop.

> **How to read this.** These are development-lab scores on 52 planted patterns, with one screenshot run per model, so small gaps are ties. The page scan currently closes popups before it captures the page, which hides 24 of the 52 patterns from every model and caps recall at about 0.54.

Full tables, speed, limits and commands: [`docs/model-comparison.md`](./docs/model-comparison.md).

## Architecture

A pnpm + nx monorepo. The extension imports only the workspace packages below.
Journey mode's agent and page controller are adapted from Alibaba's
[Page Agent](https://github.com/alibaba/page-agent) (MIT), credited in
[`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).

```
apps/
  chrome-extension/        Manifest V3 side-panel app (rsbuild + React + antd)
    src/extension/         shell · popup · settings · live-guard · journey
                           dataset-collection
    src/agent/             journey runner, tab and page control
    src/scripts/           worker.ts (background) · guard-highlighter.ts (content script)
    src/utils/             agentAnalysis facade · ragStore · exports · Supabase sync
  eval-lab/                Lab shop with planted patterns + evaluation scripts
packages/
  domain/                  Pure types + 19-category taxonomy (zero deps)
  agent/                   Journey agent, scripts and rule-based instruments
  page-controller/         Page indexing and element actions for the agent
  eval/                    Scoring, confidence intervals and report tables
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
reports/ · research_notes/   Literature reviews and their source notes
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
> offers 49 cloud and local providers, plus any OpenAI-compatible address
> under **Other**.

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
| Extension, inference and detection packages | Working; 615 unit tests pass |
| `browser` and `persistence` packages | In use, no unit tests yet |
| Journey mode | Beta; tested on the lab, needs a model with tool calling |
| Gemma fine-tuning | Adapters trained; full-test evaluation pending |
| Detection accuracy across 19 categories | Measured on the [evaluation lab](#evaluation); real shops not measured yet |

## Documentation

- [`docs/README.md`](./docs/README.md) — index of every document
- [`PROJECT_README.md`](./docs/project/PROJECT_README.md) — full project documentation
- [`journey-mode.md`](./docs/journey-mode.md) — multi-page detection: scripts, evidence, safety
- [`dataset-collection.md`](./docs/dataset-collection.md) · [`dataset-release.md`](./docs/dataset-release.md) — collecting, reviewing and releasing the dataset
- [`evaluation.md`](./docs/evaluation.md) · [`evaluation-protocol.md`](./docs/evaluation-protocol.md) · [`annotation-guideline.md`](./docs/annotation-guideline.md) — how results are measured
- [`ui-redesign.md`](./docs/ui-redesign.md) — the side panel redesign
- [`reports/`](./reports/) — research reports on dark pattern detection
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
