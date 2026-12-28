# Model comparison (December 2026)

Eight vision models scanned the same 19 pages of the [evaluation lab](./evaluation.md) through the
real extension. The question was which model to use for page scans, and which analysis method.

**Short answer:** with the screenshot method, use **Gemma 4 31B**. It ties with Qwen 3.8 27B for the
best F1 and has the fewest false alarms. With numbered elements (the current default), **Qwen 3.6 35B**
did best and Gemma came fourth. The gaps are small, and each model has only one screenshot run, so
treat close scores as ties.

## Setup

- **Pages:** 19 English pages from 7 development-lab shops, including 3 pages of an honest shop.
  They hold 52 planted patterns that are visible on a single page.
- **Method:** each run used its own process and a fresh browser profile, with the extension's
  Dataset Collection queue. Temperature, prompts and limits are the extension's own.
- **Runs:** one with the whole-screenshot method, and two with numbered elements (the default).
- **Models:** served by one OpenAI-compatible cloud API, called at most 9 times a minute.
- **Date:** 28 December 2026.

## Results: screenshot method

| Model | Precision | Recall | F1 | False alarms | Visible patterns found (of 28) |
|---|---|---|---|---|---|
| Qwen 3.8 27B | 0.79 | 0.52 | **0.63** | 7 | 27 |
| Gemma 4 31B | 0.84 | 0.50 | **0.63** | 5 | 26 |
| Muse Glimmer 30B | 0.77 | 0.52 | **0.62** | 8 | 27 |
| GLM 5.3 Flash | 0.72 | 0.50 | **0.59** | 10 | 26 |
| DeepSeek 4.1 Flash (1214) | 0.76 | 0.48 | **0.59** | 8 | 25 |
| Qwen 3.6 27B | 0.74 | 0.48 | **0.58** | 9 | 25 |
| MiMo 2.6 Flash | 0.61 | 0.54 | **0.57** | 18 | 27 |
| Qwen 3.6 35B | 0.79 | 0.44 | **0.57** | 6 | 23 |

## Results: numbered elements (run 1 / run 2)

| Model | Precision | Recall | F1 | False alarms | Visible patterns found (of 28) |
|---|---|---|---|---|---|
| Qwen 3.6 35B | 0.85 / 0.88 | 0.42 / 0.44 | **0.56 / 0.59** | 4 / 3 | 22 / 23 |
| MiMo 2.6 Flash | 0.74 / 0.77 | 0.44 / 0.46 | **0.55 / 0.58** | 8 / 7 | 23 / 24 |
| Qwen 3.6 27B | 0.84 / 0.81 | 0.40 / 0.42 | **0.55 / 0.56** | 4 / 5 | 21 / 22 |
| Gemma 4 31B | 0.75 / 0.72 | 0.40 / 0.44 | **0.53 / 0.55** | 7 / 9 | 21 / 23 |
| DeepSeek 4.1 Flash (1214) | 0.78 / 0.72 | 0.40 / 0.40 | **0.53 / 0.52** | 6 / 8 | 21 / 21 |
| GLM 5.3 Flash | 0.73 / 0.70 | 0.31 / 0.27 | **0.43 / 0.39** | 6 / 6 | 16 / 14 |
| Qwen 3.8 27B | 0.72 / 0.67 | 0.25 / 0.23 | **0.37 / 0.34** | 5 / 6 | 13 / 12 |
| Muse Glimmer 30B | 0.57 / 0.67 | 0.15 / 0.19 | **0.24 / 0.30** | 6 / 5 | 8 / 10 |

## Speed and reliability

| Model | Median reply | Slowest 10% take over | Output tokens per call | Replies cut off |
|---|---|---|---|---|
| Qwen 3.6 35B | 3.3 s | 16.9 s | 1176 | 22 of 135 |
| MiMo 2.6 Flash | 3.5 s | 8.5 s | 352 | 0 of 91 |
| Qwen 3.6 27B | 5.0 s | 31.8 s | 926 | 7 of 126 |
| DeepSeek 4.1 Flash (1214) | 5.1 s | 9.2 s | 706 | 0 of 91 |
| Gemma 4 31B | 6.2 s | 15.6 s | 212 | 0 of 93 |
| Qwen 3.8 27B | 6.6 s | 49.6 s | 594 | 0 of 70 |
| GLM 5.3 Flash | 13.9 s | 31.4 s | 1439 | 2 of 84 |
| Muse Glimmer 30B | 14.7 s | 27.7 s | 1462 | 0 of 85 |

Times are per API call, across all of a model's runs. They depend on the provider's load that day.
Whole-run times are not compared, because the request limit sets them. A reply is cut off when it
reaches 4,096 output tokens. For Qwen 3.6 35B this happened 22 times, all in its screenshot run, so
that score may understate the model.

## What the results show

1. **The page scan hides popups from every model.** Before capturing, it clicks every close button
   it finds (`dismissPopups` in `packages/observation`). In the lab this closes the newsletter
   popup, which holds 24 of the 52 patterns (Hard To Close, Confirmshaming and False Hierarchy on
   8 pages). That caps recall at about 0.54. The "visible patterns" column counts only the other 28.
   Journey mode records popups separately and does not use this step.
2. **The screenshot method scored higher for six of the eight models.** MiMo 2.6 Flash and Qwen 3.6
   35B scored about the same with both. The gap is largest for Muse Glimmer, Qwen 3.8 and GLM, which
   often missed Reference Pricing with numbered elements; no model missed it with screenshots. This is
   a reason to review the default, not yet proof that it should change.
3. **Only MiMo flagged the honest shop,** on one of its three pages in every run. It also raised the
   most false alarms with screenshots.

## Not included

**Nemotron 3.5 Lightning 30B** reads text only. The extension sent it images, the API rejected every
call, and it has no score.

## Limits

- This is the development lab, which was used while building the detector. The scores compare models;
  they do not predict accuracy on real shops.
- 19 pages and one screenshot run per model cannot separate models a few hundredths of F1 apart.
- "Found" means the right category on the right page. Box position was not scored.
- The test browser closed or crashed during the second numbered-elements run of Qwen 3.6 35B (once)
  and Qwen 3.6 27B (twice). Those attempts produced no score and were repeated from the start.

## Run it again

Build a copy of the extension with `DPH_UI_PREVIEW_ROLE=admin` (never release that build), then:

```bash
DPH_BASE_URL=https://host/v1 DPH_API_KEY_FILE=/path/outside/repo/key \
  bash apps/eval-lab/scripts/model-comparison.sh <extension-dist> eval-results/model-comparison
```

Finished runs are skipped, so the same command resumes an interrupted comparison. `DPH_RPM` sets the
request limit and `VISION_MODELS` the list of models.
