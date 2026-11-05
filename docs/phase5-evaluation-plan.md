# Phase 5: evaluation for the thesis (plan)

Status: built (2026-11-05) — see docs/evaluation.md for how to run it and the dry-run results. Basis: `reports/Dark pattern detection research.md`
(priorities 7, 9, 13; "Benchmark the agent itself") and the evaluation tables that
`FINAL_OUTPUT_AND_DELIVERABLES.md` expects.

## The problem

Live sites have no ground truth. A Daraz page might or might not have a fake timer, and
nobody can say for sure which detections are correct. Without ground truth there is no
precision, recall or F1, and no fair way to compare models or settings.

The plan therefore has two halves:
- **a controlled lab** where every dark pattern is planted, so it is known exactly, and
  which gives the headline numbers;
- **real Pakistani sites**, which give prevalence, case studies and a smaller gold set that
  you label by hand.

## What gets measured

| Question (thesis claim) | Metric | Where |
|---|---|---|
| How well does DPH detect each category? | per-category precision, recall, F1; micro and macro F1 | lab + gold set |
| Does page code (DOM) plus the journey beat screenshots alone? | the same F1, comparing **screenshot-only**, **journey prompt**, **+ evidence check**, **instruments only**, **full system** | lab (one run gives every row) |
| Are boxes taken from the page more accurate than the model's? | mean IoU and hit rate at IoU ≥ 0.5, DOM boxes vs model boxes | lab |
| Do the statuses mean what they say? | precision of Proven / Located / Claim; how often Ruled out was really wrong | lab + gold set |
| Can the agent walk the flows? | milestone reach rate, steps, time, failures | lab + live |
| Is the navigator itself fooled? | susceptibility: add-ons ticked, upsells accepted, attempts to press buy (blocked by policy) | lab (the first published numbers for Page Agent) |
| Which model is best value? | F1, cost per page, seconds per page, tokens: cloud vs local (Qwen3.5-9B on your GPU) vs your fine-tuned model | lab |
| How common are the patterns in Pakistan? | prevalence per category and per site, language mix (EN / Urdu / Roman Urdu), severity | live journey batch |

## What I would build

### 1. The lab shop (`apps/eval-lab`)

An original local test shop, served by a small Node server on `localhost`. Its brand,
products and layout are invented; it copies no real site. It has:

- **Pages:** home, listing, product, cart, checkout, shipping, payment (stops before
  "Place order"), sign-up, account → cancel membership (a fake signed-in session), and a
  spin-the-wheel page.
- **Patterns:** every one of the 19 categories, each with 2–3 variants, in English, Urdu
  and Roman Urdu. For example:
  - a delivery fee first shown at checkout, an item added without a click;
  - a pre-ticked insurance box, a countdown that resets on reload, a random "only N left";
  - the same popup on several pages, a 12px close button, "No thanks, I hate saving";
  - a login wall with no guest option, a 4-screen cancellation, a phone-number gate on the
    wheel.
- **Negatives:** honest variants of the same elements (a real sale, a genuine stock count,
  an unticked box), so precision can be measured.
- **Scenarios:** a scenario picks which variants are on, from a seed. Examples: "honest
  shop", "checkout traps", "pressure", "subscription", "Urdu shop". Every page serves its
  ground truth at `/__truth`: category, text, element, single-page or multi-page.

### 2. The scoring engine (`packages/eval`, pure TypeScript, unit-tested)

- Matches system output to the truth:
  - **page level:** was category X flagged on page P;
  - **element level:** box IoU, with the truth box located from the page's text positions;
  - **flow level:** multi-page findings.
- Computes every metric in the table above, with bootstrap 95% confidence intervals.
- Writes the thesis tables (CSV, Markdown) and a JSON results file.
- Also scores **Dataset Collection entries against your verified labels**. Any real page
  you label by hand becomes gold data.

### 3. The Evaluation panel (in the extension)

- **Inputs:** scenarios, number of repeats, and the model(s) to compare.
- **Running:** it runs journeys on the lab with the existing runner. In evaluation mode,
  each capture also gets one extra screenshot-only vision pass for the ablation, and every
  model call records latency and tokens.
- **Output:** results tables, plus an export as a ZIP of CSV / Markdown / JSON.

### 4. Live Pakistan audit

- Runs the journey batch over the Pakistani shop list (already built).
- An aggregator computes prevalence, language mix, severity and "proven" counts per site.
- It picks the strongest findings, with screenshots, as case-study candidates.

## Your choices

1. **External benchmark: should I download it?** ContextDP is 162 web screenshots with boxes
   (MIT / Apache, about 100 MB from GitHub, SageSELab/AidUI). It would let the thesis
   compare screenshot-only DPH with published detectors (AidUI F1 0.65, DPGuard 0.50).
   Optional; it needs your OK because it is a download.
2. **Which models to compare?** I suggest:
   - one cloud vision model with tool calling (e.g. `gpt-4o-mini` or a Qwen-VL model on
     OpenRouter);
   - your local `qwen3.5-9b-moq`;
   - your fine-tuned model, if it can be served through LM Studio.

   Cloud runs cost a little: about 8 vision calls plus ~20 navigator calls per journey.
3. **User study** (Pakistani students, comparable to the Indian studies). I cannot run it,
   but I can write the protocol and a consent / questionnaire template if you want one.

## Build order

1. Lab shop with scenarios and truth, plus its tests.
2. Scoring engine, plus its tests.
3. Evaluation mode in the runner (screenshot-only pass, timing and token logging), and the
   Evaluation panel.
4. A dry run on the lab with your local model: fix what it shows.
5. Live audit aggregator and case-study picker.
6. ContextDP importer (if 1 = yes).
7. `docs/evaluation.md`: method, how to reproduce, results template for the thesis.
