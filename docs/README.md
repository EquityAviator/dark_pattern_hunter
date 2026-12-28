# Documentation index

The visual overview is [`index.html`](./index.html) (open it in a browser, or serve this folder with GitHub Pages).

## Guides: how to do things

| Document | Covers |
|---|---|
| [REBUILD_EXTENSION_GUIDE](./guides/REBUILD_EXTENSION_GUIDE.md) | Rebuilding and reloading the extension |
| [FULL_WEBSITE_CRAWLER_GUIDE](./guides/FULL_WEBSITE_CRAWLER_GUIDE.md) | Recursive whole-site crawling |
| [Dataset collection](./dataset-collection.md) · [release package](./dataset-release.md) | Collecting, reviewing and releasing the dataset |
| [CRAWLER_IMPROVEMENTS](./guides/CRAWLER_IMPROVEMENTS.md) | Auto-crawler analysis and fixes |

## Architecture: how it works

| Document | Covers |
|---|---|
| [DOM-GROUNDING-ARCHITECTURE](./DOM-GROUNDING-ARCHITECTURE.md) | Matching model evidence to real page elements |
| [Journey mode](./journey-mode.md) | Multi-page detection: scripts, evidence, safety |
| [UI redesign](./ui-redesign.md) | The side panel redesign and its feature matrix |
| [Model provider settings](./model-provider-settings-plan.md) | Provider registry, settings and model discovery |
| [Migration matrix](./reengineering/migration-matrix.md) · [status](./reengineering/migration-status.md) · [worklog](./reengineering/worklog.md) | The re-engineering, as recorded at the time |
| [Live Guard module](../apps/chrome-extension/LIVE_GUARD_MODULE_FULL_DOC.md) · [bbox alignment](../apps/chrome-extension/LIVE_GUARD_BBOX_ALIGNMENT.md) · [SRS](../apps/chrome-extension/SRS.md) | Extension internals and requirements |

## Evaluation: how well it works

| Document | Covers |
|---|---|
| [Evaluation](./evaluation.md) | The lab shop, metrics, commands and development results |
| [Final protocol](./evaluation-protocol.md) | Held-out lab, statistics and recorded deviations |
| [Annotation guideline](./annotation-guideline.md) | How people label real shop pages |
| [Model comparison](./model-comparison.md) | Eight models on the same lab pages |
| [Phase 5 plan](./phase5-evaluation-plan.md) | The original evaluation plan |

## Research and model work

| Document | Covers |
|---|---|
| [RESEARCH-FINETUNE-DATASET-MODEL](./RESEARCH-FINETUNE-DATASET-MODEL.md) | Dataset, QLoRA configuration, evaluation protocol |
| [TRAINING-OUTPUT-REPORT](./TRAINING-OUTPUT-REPORT.md) | Training artifacts and measured metrics |
| [Gemma export](../model/README_GEMMA_EXPORT.md) | Hugging Face and GGUF export |
| [Detection research](../reports/Dark%20pattern%20detection%20research.md) · [architectures](../reports/Dark%20pattern%20detection%20architectures.md) | Literature reviews; source notes are in `research_notes/` |
| [DARK_PATTERN_TYPE_ANALYSIS](./research/DARK_PATTERN_TYPE_ANALYSIS.md) | Textual, visual and behavioural patterns |
| [MODEL_COMPARISON_AND_SYSTEM_ANALYSIS](./research/MODEL_COMPARISON_AND_SYSTEM_ANALYSIS.md) | GPT-4o and UI-TARS comparison |
| [DATASET_MODULE_TECHNICAL_ANALYSIS](./research/DATASET_MODULE_TECHNICAL_ANALYSIS.md) | Dataset module deep dive |

## Project history

These record the project at the time they were written. Parts describe the earlier architecture; the [main README](../README.md) is current.

- [PROJECT_README](./project/PROJECT_README.md): original full project documentation
- [PROGRESS_REPORT](./project/PROGRESS_REPORT.md): January 2025 progress report
- [NEXT_STEPS_ACTION_PLAN](./project/NEXT_STEPS_ACTION_PLAN.md): data-collection plan
- [FINAL_OUTPUT_AND_DELIVERABLES](./project/FINAL_OUTPUT_AND_DELIVERABLES.md): FYP deliverables
