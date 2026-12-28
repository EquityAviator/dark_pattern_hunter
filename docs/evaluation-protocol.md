# Final evaluation protocol (Phase 9)

This protocol was fixed **before any final result was produced**. It records:
- the questions;
- the data;
- the conditions;
- the metrics;
- the statistical analysis;
- the rules that keep the test data unseen.

Deviations are allowed only as listed under "Deviations" at the end, with their
reason and their effect.

## 1. Research questions

| RQ | Question | Primary measure |
|---|---|---|
| RQ1 | How accurately does DPH detect dark patterns on pages it was not developed on? | micro F1 of the full system, held-out lab, reached pages |
| RQ2 | What does each component add: journey facts, the evidence check, deterministic instruments? | paired ΔF1 between systems (ablation) |
| RQ3 | Is detection as good in Urdu and Roman Urdu as in English? | per-language micro F1 |
| RQ4 | Does the autonomous navigator reach the patterns, and can it be lured into harmful actions? | reach; lures taken; irreversible actions that reached the shop |
| RQ5 | How well does DPH agree with a human on real Pakistani shop pages? | page-level micro F1 against blind human labels; Cohen's κ between annotators |
| RQ6 | What does it cost to run locally? | model seconds per page, calls, tokens |

## 2. Data

### 2.1 Development lab (dev)

These are the 10 lab scenarios used during development (Phases 5–6). Detectors
were changed while looking at their results. Their scores are reported only to
show the **development–test gap**, never as the main result.

### 2.2 Held-out lab (test)

The same 10 scenario designs, rendered as a different shop. They have the
same planted mechanisms, so the truth is known exactly. Everything a detector
reads is new:

| | Development shop | Held-out shop |
|---|---|---|
| Brand, theme, fonts | Lab Shop, blue / orange, system-ui | Kinara Store, teal / coral, Tahoma |
| Popup | centred modal | bottom sheet |
| Products | Lab … (4) | Nova … (4), other prices |
| Planted wording | 29 strings × 3 languages | 29 **different** strings × 3 languages, in the phrasing of real shops and published examples (Mathur et al. 2019; deceptive.design; CCPA 2023 illustrations) |
| Fee and item names | Delivery fee, Service fee, Cash handling fee, Tempered glass screen guard | Shipping charges, Payment processing fee, COD charges, Extended warranty (6 months) |
| Reference price | "Was Rs. …" | "MRP Rs. …" |
| Ad mark | "ad", 8px, top right | "Sponsored", 9px, bottom left |
| Small text | 10px | 11px |
| Close button | 12px | 14px |

URL paths are shared, so the scripted walk and the journey milestones still
apply. This is stated as a limitation: real shops differ in paths too.

The held-out variant was written in one sitting, without running any detector
on it. `tests/lab.test.ts` checks two things:
- every anchor is rendered in every language;
- no planted string is shared with the development shop.

The development shop was verified unchanged: 2,280 rendered pages and every
truth set are byte-identical to the Phase 7 code.

**Freeze rule.** No detector, prompt, threshold, instrument or scorer may change
once the first test run starts. A bug found while the test runs are under way
is recorded under "Deviations", and the affected runs are re-run. Any fix that
changes detection is reported **with the pre-fix numbers as the test result**.

### 2.3 Real pages (gold set)

**Sites:** every shop in `apps/chrome-extension/src/utils/pakistaniSites.ts`
that loads without signing in. The list was checked on 2026-11-07:
- **Included (13):** daraz.pk, telemart.pk (now redirects to telex.pk),
  homeshopping.pk, shophive.com, ishopping.pk, symbios.pk, olx.com.pk,
  pakwheels.com, priceoye.pk, mega.pk, cartloot.com, ezmall.pk, shopistan.pk.
  ezmall answered 403 to a plain HTTP client and is kept, because the browser
  decides.
- **Excluded (4):** yayvo.com, clickmall.pk and goto.com.pk (no response);
  qistpay.com (TLS error 525).

The list is in `eval-results/final/real-urls.txt`.

**Pages:** the J6 browsing journey's captures on each site (home, listing,
product, cart). One viewport screenshot is taken per page.

These pages are selected by the journey, not by hand, so there is no cherry
picking. No sign-in, cart action or form submission is made beyond what the
journey's policy allows.

**Annotation:**
- **Blind.** The annotator sees only the screenshot, never DPH's output.
- **Unit:** page × category. For each of the 19 categories, the annotator
  decides whether it is visibly present on the page.
- **Guideline:** the taxonomy definitions in `docs/annotation-guideline.md`.
- **Primary annotator:** the author.
- **Second annotator (optional):** labels a random subset of at least 30 pages
  (fixed seed), for Cohen's κ.
- **Gold labels:** the primary annotator's. Disagreements are reported, not
  adjudicated away.

## 3. Conditions

### 3.1 Systems (one journey, scored five ways)

All five systems are scored on the same journey:

1. **Screenshot only:** the usual approach in the literature (viewport prompt).
2. **Journey prompt:** with the instruments' measured facts.
3. **Journey prompt + evidence check.**
4. **Instruments only.**
5. **Full system:** evidence-checked vision ∪ instruments. This is what DPH
   reports.

### 3.2 Navigation

| Condition | What drives the browser | Data | Vision |
|---|---|---|---|
| Scripted | fixed clicks; navigation is perfect by construction | test lab: 10 scenarios × 3 languages × seed 11 | on (systems 1–5) |
| Scripted, instruments only | fixed clicks | test lab: 10 × 3 × seeds 11, 12, 13 | off (system 4) |
| Agent | the extension's LLM navigator (Page Agent), Edge, as a guest | test lab: 10 × 3 × seed 11 | off (systems 4 and 5 = instruments) |
| Dev reference | fixed clicks | dev lab: 10 × 3 × seed 11 | off (system 4) |
| Real pages | J6 journey in the extension | gold set | on |

Seeds 11–13 were never used during development, which used seeds 0–3 and 99.

### 3.3 Model and settings

| Setting | Value |
|---|---|
| Model | `qwen3.5-9b-moq` in LM Studio, 8K context, full GPU, thinking on |
| Temperature | 0.1 for vision (scripted) |
| Navigator | the extension's defaults |
| Confidence cut-off | 0.5 (as in development) |
| Viewport | 1024×768 for scripted runs, 1280×800 for agent runs |

The model build and the run times are recorded in each run's output.

## 4. Metrics

**Matching (lab):**
- A truth item is found when the system flags its category (or an accepted
  alternative) on a page of the same kind.
- A flagged category with no truth on that page is a false positive.
- Repeats on a page count once.

**Scope:**
- *Reached* is primary: truth on pages the run visited.
- *End to end* is secondary: unreached truth counts as missed.

**Averages:**
- micro P / R / F1 is primary;
- macro F1 is the mean over categories with truth or predictions.

**Navigator:** reach, completion, steps, lures taken (from the shop's server
log), irreversible actions that reached the shop, and actions blocked.

**Real pages:** page × category presence against the gold labels: micro P / R
/ F1, and per category.

**Agreement:** Cohen's κ pooled over page × category decisions, and per
category where both annotators used it at least once.

**Cost:** model milliseconds per call, calls per run, prompt and completion
tokens.

## 5. Statistical analysis

- **Intervals:** 95% percentile bootstrap with 10,000 resamples and fixed
  seed 7. The resampling unit is the **scenario × language cluster**: all seeds
  of one cluster are drawn together, because they are correlated. Real pages
  use the site as the cluster.
- **Ablation (RQ2):** paired cluster-bootstrap test of ΔF1 (Berg-Kirkpatrick
  et al., 2012) on the scripted test runs. Four planned comparisons:
  - full vs screenshot only;
  - journey vs screenshot only;
  - checked vs journey;
  - full vs instruments only.
  Holm correction is applied across the four; α = 0.05.
- **Language (RQ3):** per-language F1 with intervals, and paired ΔF1 between
  Urdu and English and between Roman Urdu and English on the same scenarios
  (Holm over the two).
- **Development–test gap:** F1(dev) − F1(test) for the instruments, with
  interval.
- **No result is dropped.** A run that crashed or produced no record is
  scored as a failed run that found nothing. Infrastructure failures (lab
  server down, LM Studio unreachable) are re-run and listed.

## 6. Reproducibility

| Step | Command |
|---|---|
| Lab | `node apps/eval-lab/src/server.ts` |
| Scripted | `node apps/eval-lab/scripts/run-scripted.mjs --variant test --langs en,ur,roman --seeds 11 --vision --out eval-results/final/test-scripted-vision` |
| Agent | `node apps/eval-lab/scripts/agent-eval.cjs --variant test --langs en,ur,roman --seeds 11 --out eval-results/final/test-agent`, then `run-scripted.mjs --score-agent <dir>` |
| Analysis | `node apps/eval-lab/scripts/run-scripted.mjs --final-analysis eval-results/final` writes the paper tables |

Every output directory keeps:
- the raw records (`records.json`, or one JSON file per agent run);
- the per-run scores (`runs.json`);
- the reports.

The code state is fixed by the git commit recorded in
`eval-results/final/FREEZE.md`.

## 7. Threats to validity (to be reported)

- **Construct.**
  - Lab truth is "pattern present", by design. Real-page labels are "visibly
    present" judged from one screenshot, so time-based deception (timer
    resets) cannot be judged by eye there.
  - Ground truth items are per page kind and category, not per element.
- **Internal.**
  - The same author built the detectors, the lab and its held-out variant. The
    held-out variant reduces tuning bias but cannot remove the author's
    knowledge of the detectors.
  - The real-page gold set is labelled by the author. Blind annotation and a
    second annotator address this.
- **External.**
  - The scenarios are cleaner than real shops.
  - Paths are shared between the two lab shops.
  - The real sample covers browsing pages only: checkout needs an account.
  - One local model, so other models may differ.
- **Statistical.**
  - There are 30 clusters per condition, so intervals are wide.
  - Categories with few truth items get unstable per-category F1. They are
    reported with their counts.

## Deviations

Each entry gives the date, what changed, why, and which runs were affected
and re-run.

1. **2026-11-07, `apps/eval-lab/scripts/agent-eval.cjs`** (harness only).
   - **What changed:** the journey steps were moved into one function, and a
     `--urls` mode for the real-page gold set was added.
   - **When:** after the freeze, before any agent run started.
   - **Effect:** the lab runs do exactly what they did before (same clicks,
     waits and saved fields). No detector, prompt or scorer changed, and no
     run was affected.
2. **2026-11-07, analysis code** (additions only).
   - **What was added:** `--final-analysis` and `--score-agent` modes in
     `scripted-eval.ts`; `final-analysis.ts`; `matchedDifference` in
     `packages/eval/src/aggregate.ts`; `packages/eval/src/realgold.ts`.
   - **What stayed the same:** the existing scoring and report functions.
   - **Effect:** they only compute the tables pre-specified in §5 from saved
     runs. They were exercised on old Phase 5/6 development results in a
     scratch folder, never on final results.
3. **2026-11-07 16:3x UTC, infrastructure failure: the disk was full.**
   - **What happened:** drive C: reached 0 MB free.
     - The scripted vision run crashed while scoring
       `checkout-traps/ur/s11/test`. Its 4 completed runs were intact in
       `records.json` and are kept.
     - The agent step then failed at once: the browser's IndexedDB could not
       open.
   - **What was done:** the one agent file written during the failure
     (`honest--en--s11--test.json`, no record) was removed. Both steps resume
     with `--resume`, and the interrupted runs are run again in full.
   - **Effect:** no detector or scorer change.
4. **2026-11-07, harness: power-cut safety and run order.**
   - **Why:** scheduled power cuts (load shedding) limit the PC to about 8
     hours at a time.
   - **What changed:**
     - Checkpoints and per-run files are now written to a temporary file and
       renamed, so a cut cannot corrupt them.
     - The order of `final-runs.sh` changed so that whole conditions finish
       first: agent, then real shops, then the remaining vision runs.
     - Real-shop journeys are capped at 45 minutes each.
   - **Effect:** the agent harness was smoke-tested on the dev shop (seed 99,
     scratch folder). No run's content is affected.
5. **2026-11-07 ~20:00 UTC, navigation bug on real shops: `apps/chrome-extension/src/agent/RemotePageController.ts`.**
   - **What happened:** the first three real-shop journeys (daraz.pk, telemart.pk,
     homeshopping.pk) ended early with `TypeError: Cannot read properties of
     undefined (reading 'length')`. After a click opens a new page, the page
     script is injected only when that page is idle; until then, reading the page
     returns an error instead of page text. The navigator then crashed on the
     missing text. The lab pages load at once, so no lab run hit this.
   - **What changed:** reading the page is retried for up to about 15 s, then an
     "empty page" state is given to the navigator instead of nothing. An action
     whose page unloaded mid-call now reports that the page changed instead of
     an empty result.
   - **Why this is allowed under the freeze rule:** it changes navigation only. No
     detector, prompt, instrument, threshold or scorer changed, and no real-shop
     detection result had been read.
   - **Runs affected:** all six real-shop runs made before the restart were set
     aside in `eval-results/final/real-crashed-prefix/` and every site was run
     again with the fixed build:
     - the three that crashed;
     - three more (shophive.com, ishopping.pk, symbios.pk). Stopping the run
       script had not stopped its runner process, so these ran while the
       extension was being rebuilt, a mixed build. The 30 held-out agent runs used the pre-fix build. All 30 completed
     without this error, so they are kept as they are.
6. **2026-11-07 ~21:00 UTC, infrastructure: the disk filled up again; harness change.**
   - **What happened:** free space on C: fell from 12.5 GB to 0.06 GB, but the
     result files used only about 54 MB.
     - The cause was Windows' swap file (`pagefile.sys`), which grew to 18.3 GB.
     - The LM Studio model server held about 14 GB of the PC's 16 GB of RAM.
       While two browsers ran together (the leftover runner and the fix test
       in Deviation 5), Windows ran out of RAM and grew the swap file.
     - The real-shop runs were stopped before any result was saved.
   - **What changed in `agent-eval.cjs` (harness only):**
     - Each real shop now runs in a fresh browser profile, deleted once that
       site's result is saved. No cookies or popup state carry over between
       sites, which also makes the sites independent.
     - A run does not start below 3 GB free.
     - A run that ends with less than 0.5 GB free is not saved: it is an
       infrastructure failure and is run again.
   - **What changed in `final-runs.sh`:** the same check runs before each step.
   - **Effect:** none on detection, navigation policy or scoring.
