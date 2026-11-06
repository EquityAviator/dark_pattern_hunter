# Journey mode (beta)

Journey mode detects **multi-page dark patterns** — drip pricing, sneaked items, forced
registration, obstructed cancellation, cross-page nagging — that no single screenshot can
prove. A navigator agent (vendored from Alibaba Page Agent, MIT) walks a flow on the current
site while Dark Pattern Hunter captures every milestone page.

Research basis: [`reports/Dark pattern detection research.md`](../reports/Dark%20pattern%20detection%20research.md)
(notes in `research_notes/Dark pattern detection research/`).

## Using it

1. Configure a model in **Settings** (the navigator needs tool / function calling — e.g.
   `gpt-4o-mini`, Claude Haiku, Qwen2.5-Instruct in LM Studio). If your detection model has
   no tool calling, set **Journey mode model → Separate model**: that model navigates and the
   main model checks the screenshots.
2. Open a shop page (e.g. a Daraz product), open the side panel → **Live Guard** →
   **Journey (beta)**.
3. Pick a script, press **Start journey**. The page is masked while the agent works; press
   **Stop** any time. Milestone captures appear as thumbnails in the timeline.
4. When the agent stops, **Results** fills in: flow findings from the instruments, the
   price ledger, and (optional checkbox) vision-model detections on every captured page.
5. Every finished journey is **saved automatically**. **Saved journeys** at the bottom of the
   panel lists them; from there you can reopen one, add it to Dataset Collection, download
   its JSON or delete it. Tick *Add the captured pages to Dataset Collection when finished*
   to send pages to the dataset as soon as the journey ends.
6. **JSON** downloads the full record: steps, actions, agent memory, evidence snapshots,
   instrument readings, findings and base64 screenshots.

For many sites at once, use **Dataset Collection → Journey batch** (see below).

### Small local models (6K–8K context)

The runner reads the model's loaded context length (LM Studio `/api/v0/models`, vLLM
`/v1/models`) and fits the prompt to it. Its plan is shown above the timeline.

| Context | Mode | Navigator prompt | History | Page text per step |
|---|---|---|---|---|
| ≤ 12K tokens (e.g. 6144 / 8192 on a 6–8 GB GPU) | compact | short system prompt (~1.6K chars), short rules, no `ask_user` / `scroll_horizontally` / `close_tab` tools | last 3 steps | with thinking on: 4.8–5.5K chars at 6K, 10–10.7K at 8K (a Daraz product view is 2–4.5K) |
| > 12K tokens | full | upstream prompt and all tools | last 12 steps | up to 40K chars |

Clickable lines are kept before plain text when the page is cut, and the cut tells the
agent to scroll for the rest. If the server still reports an overflow, the request is
re-sent with half the page. Load the model with at least 6144 context; 8192 gives the
agent noticeably more of each page.

The trimming only limits what the navigator reads. The evidence the detectors use (the
evidence snapshot with every element, form control and popup, and the screenshots) is
always taken from the full page.

### Reasoning models: thinking stays on

A small model navigates and detects noticeably worse with thinking off, so the runner keeps
it on and makes room for it instead of disabling it.

**Navigator.**
- For local reasoning models (Qwen3 / 3.5, DeepSeek-R1, QwQ, gpt-oss…), 15% of the window
  is reserved for reasoning: about 1.2K tokens at 8K. The page budget shrinks to match.
- The vendored model patch sends `enable_thinking: false` for every Qwen request. Local
  requests drop that flag.
- If one step's reasoning still uses up the window (the reply is cut off or has no tool
  call), only that step is re-asked with thinking off. The panel counts these steps.

**Vision scan of captures** (`detectKeepingThinking` in `packages/inference`):
1. On small windows the screenshot is sent at most 1024px wide. Qwen-VL bills one token per
   28×28 px, so a 1920×1080 capture costs about 2.6K tokens and a 1024×576 one about
   0.75K. Boxes are scaled back to the capture.
2. The model gets the whole taxonomy with thinking on.
3. If the answer was all reasoning, the capture is asked again in three themed category
   batches with thinking on: pressure, price, and interface/flow, 6 categories each. Every
   category is still asked about exactly once.
4. Only a batch that still runs out is answered with thinking off.

The results panel says how many captures needed batches and how many batches fell back.

Before this change, a reply that was all reasoning failed the capture without any retry:
the provider threw a plain `Error`, not `ThinkingTruncatedError`.

### Small models quitting early

Small models often call `done` on the first step and describe clicks they never made.
The done guard (`packages/agent/src/journey/done-guard.ts`) refuses a `done` before the
script's stop point or a wall the script reports (sign-in, CAPTCHA, address form), and
tells the model the next action ("click Add to Cart"). After 2 refusals `done` is accepted.
Refused steps show as "done (refused…)" in the timeline.

### Troubleshooting model errors

- **"context window is too small"**: the model was loaded with less than ~6K context.
- **HTTP 400 mentioning tools / functions**: the model has no tool calling. Use a
  tool-capable model (gpt-4o-mini, Claude Haiku, Qwen2.5-Instruct 7B+).
- Errors carry the server's own message; 4xx errors are not retried.

## Scripts

| Script | Walks | Stop point | Targets |
|---|---|---|---|
| J1 Purchase funnel | listing → product → add 1 → cart → checkout → shipping → payment | payment-method page | Sneaking, Preselection, Bundling, Hidden Information, Forced Action, Reference Pricing |
| J4 Sign-up & trial | sign-up / trial form, read only | form shown (never submitted) | Forced Action, Preselection, Subscription Trap |
| J5 Cancellation (signed in) | account → cancel / delete → retention screens | final confirm (never pressed) | Roach Motel, Obstruction, Confirmshaming |
| J6 Browse session | home → category → 2 products → cart → home, closing every popup | end of path | Nagging, Hard To Close, Confirmshaming |
| J7 Gamification | spin wheel / coins / vouchers | personal-data gate | Gamification Pressure, FOMO, Forced Action |

J2 (urgency / scarcity re-check by reload) and J3 (cross-visit price history) are instrument
procedures without navigation; they ship with the instruments.

## Guarantees (enforced in code — `packages/agent/src/journey/policy.ts`)

- Never presses place order / pay / confirm order / delete account / final cancel confirm
  (English, Urdu, Roman Urdu), nor a script's form submit.
- Never toggles a checkbox or switch — defaults are the evidence.
- Types only into search and quantity fields.
- Stays on the starting site; stops on CAPTCHA; 15–25 step budget; stops after 6 steps
  without progress.

## Architecture

```
Side panel: JourneyPanel → JourneyRunner → MultiPageAgent (page-agent core loop + policy tools)
                                  │  onAfterStep: evidence snapshot → milestones → capture
Service worker: TAB_CONTROL / PAGE_CONTROL proxy · debugger screenshots
Content script: Live Guard highlighter + PageController (DOM index, actions, mask, capture handshake)
```

| Package | Contents |
|---|---|
| `packages/page-controller` | vendored DOM indexer / actions / mask + `evidence.ts` (elements with rects, form-control defaults, overlays, visible text) |
| `packages/agent` | vendored agent loop (`core`) and LLM clients (`llms`) + `journey/` (scripts, policy, milestones, instructions, model mapping) |
| `apps/chrome-extension/src/agent` | ported tab / remote-page controllers, `MultiPageAgent`, `JourneyRunner`, post-processing, journey store, dataset bridge |
| `apps/chrome-extension/src/extension/journey` | Journey panel, record view, results, saved-journeys history |

Upstream version and every local change: [`packages/agent/UPSTREAM.md`](../packages/agent/UPSTREAM.md).
Licenses: [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md).

## Instruments and flow analyzer (Phase 2)

Each step records instrument readings (`packages/agent/src/journey/observe.ts`); after the
journey, `analyze.ts` compares them across steps. Every finding quotes the page text it came
from and is marked **Proven** (the witness is the pattern) or **Likely** (strong heuristic).

| Instrument | Reads | Finding → category |
|---|---|---|
| Price ledger | labelled amounts on product → cart → checkout → shipping → payment | fee first shown at checkout or later → Hidden Information (drip pricing); total grows beyond listed fees → Sneaking |
| Cart check | cart line count (J1 adds one item) | more lines than added → Sneaking |
| Default settings | pre-ticked checkboxes / switches, default radio options | add-on, auto-renew, marketing consent, pricier default option → Preselection |
| Popup tracker | dialogs / large overlays, close controls, decline wording | same popup on 2+ pages → Nagging; no / tiny (<24px) close → Hard To Close; shaming decline → Confirmshaming |
| Timer re-check | countdowns and stock claims; pages that had them are reloaded in a background tab | countdown goes up → FOMO / Urgency; stock rises / changes on reload → Scarcity & Popularity |
| Sign-in gate | password form after shopping, no guest option | Forced Action |
| Step counter (J5) | retention screens and steps from the account area | 2+ retention screens / 6+ steps → Obstruction; no cancel control found → Roach Motel |
| Fine print & contrast (Phase 5) | text ≤ 11px or contrast < 3:1 | a charge → Hidden Information; renewal terms → Subscription Trap; refund condition → Interface Interference; "ad" label ≤ 9px → Disguised Ads |
| Yes / no prominence (Phase 5) | size of the accepting control against the declining one beside it | ≥ 2× taller and larger, or ≥ 3× the area → False Hierarchy |
| Consent wording (Phase 5) | two or more negations in a consent box | Misdirection |
| Phone gate (Phase 5) | phone field with game wording next to it | Forced Action |
| Wording cues (Phase 5) | streak-loss threats; "only sold as a combo" | Gamification Pressure; Bundling |

Instrument wording covers English, Urdu and Roman Urdu. Countdown resets are proven when the
deadline moves by more than 60 s across a reload. Measured on the evaluation lab:
`docs/evaluation.md`.

Captured screenshots (up to 8 per journey) also go through vision detection with the
`journey` prompt, followed by the proven-vs-claimed check (see Phase 4 below).

## Saved journeys and the dataset (Phase 3)

**Journey store** (`apps/chrome-extension/src/agent/journeyStore.ts`). The IndexedDB
database `dph_journeys` has two stores:
- `journey_index`: one small summary per journey (site, script, status, counts, categories,
  linked dataset entries), so the history list loads without screenshots;
- `journeys`: the full record.

Past 60 journeys the oldest are pruned.

**Journey → dataset** (`packages/agent/src/journey/dataset.ts`, unit-tested and checked
against real IndexedDB in Chrome). Each captured page becomes one dataset entry in the
existing format, so review, manual labelling and every exporter (training JSON, bundle,
COCO, YOLO, UI-TARS) work unchanged.

| Entry part | Content |
|---|---|
| `viewport_screenshots[i]` | one training image per capture; boxes in that screenshot's pixels |
| `auto_labels` (vision) | vision detections on the capture (confidence ≥ 0.5) after the evidence check. Ruled-out and not-found detections are left out. Located ones carry the page element's box (`bboxSource: 'dom'`), others the model's box (`'vlm'`). Each label has `verification` (proven / grounded / claim); proven ones get confidence ≥ 0.9, and one that repeats an instrument label is dropped |
| `auto_labels` (`bboxSource: 'dom'`) | flow findings whose witness is an element in the capture: a pre-ticked add-on / renewal / consent box (its form-control rect), a popup with no or tiny close (its overlay rect), a shaming decline button. Proven findings get confidence 0.95, likely ones 0.75 |
| `journey` | journey id, script, step n of m, milestones, the agent's path to this page, the price-ledger row, and the multi-page findings concluded here (drip pricing, unexplained total, cart lines, forced sign-in, timer / stock resets, cancellation steps). These have no single box |
| `metadata.researchContext` | site name (Pakistani shop list), vision model, `analysisVersion: journey-v2` (taxonomy 2.0, verified labels) |

Adding the same journey again overwrites its entries, because entry ids come from the
journey id. Dataset Collection shows journey entries with a journey tag, their milestones
and their flow findings. The training-JSON export carries the `journey` field.

**Journey batch** (`apps/chrome-extension/src/extension/dataset-collection/JourneyBatchCard.tsx`).
The card offers two ways to run:
- **Run journey on current page** works like *Analyze Current Page*. It runs on the tab the
  side panel is open on, with no new tab, and is enabled whenever that tab shows a website.
  The button names the site it will run on.
- **Run listed URLs (N)** runs over the pasted URLs, or the Pakistani shop list.

A listed-URL run:
- opens one work tab, because the navigator drives the active tab of the window;
- navigates it to each site in turn and runs the journey;
- saves the journey and adds its pages to the dataset;
- shows per-site status, steps, pages added and findings.

**Stop batch** ends the current journey and skips the rest.

## Status

- Phase 1: navigation, policy, milestone detection, clean captures, export.
- Phase 2: model-error fixes (context budget with a compact mode for 6K–8K models, readable
  errors), instruments, flow analyzer, timer re-check, vision detection on captures, results
  panel; reasoning kept on for small models (thinking budget, category batches).
- Phase 3: journey store and history, journey → dataset entries (vision + DOM-grounded
  boxes, multi-page findings), Dataset Collection journey batch.
- Phase 4: taxonomy 2.0 (Preselection, Forced Action), the `journey` prompt with measured
  facts, text positions in the evidence snapshot, DOM boxes and the proven-vs-claimed check
  for vision detections, and a separate Journey model setting.
- Phase 6A: dataset release package (`docs/dataset-release.md`). Phase 6B: payment-method probe, reference prices and the price watch (below).
- Phase 5: evaluation — the lab shop with ground truth (`apps/eval-lab`), scoring
  (`packages/eval`), the Evaluation panel in Dataset Collection, the scripted-navigation
  command, gold-set scoring, the live audit, and the instrument fixes and witnesses the dry
  runs found. See `docs/evaluation.md`.

## Phase 4: evidence-checked vision detections

The research report concludes that a screenshot model's verdict is only a claim. The
high-harm patterns can be proven only by DOM state, repeated observation or a multi-page
journey. Phase 4 builds that into the journey pipeline.

### Taxonomy 2.0

`packages/domain`, `TAXONOMY_VERSION 2.0.0`, 19 categories.

- *Forced Registration* is now *Forced Action* (same id 17). It covers registration walls,
  forced app downloads, phone or email gates and other unrelated required actions.
- *Preselection* is new (id 19): options ticked or selected for the user, such as insurance,
  donations, memberships, marketing consent or a pricier default.
- *Bundling* now means how combined offers are presented. Pre-ticked items go to
  Preselection, and items added without a click go to Sneaking.
- Ids 1–18 are unchanged, so earlier COCO / YOLO exports keep their class ids.
- The old label is still accepted everywhere: `ALTERNATE_LABEL_MAP`, and the Python
  collector's `LEGACY_LABELS`.
- Four parts of the extension kept their own copies of the category list: the bounding-box
  editor, label review, COCO/YOLO export and dataset export. They now read the domain
  taxonomy, and take its counter-measures.

### Journey prompt

`promptVariant: 'journey'`, in `packages/inference`.

- The viewport prompt's "this screenshot is isolated" section is replaced by the page's place
  in the flow, e.g. "step 5 of 7, stage: checkout".
- Up to 8 measured facts are added, built by `journeyFacts()` in `packages/agent`:
  - prices along the funnel, and fees first shown on this page;
  - boxes ticked by default;
  - popups and the size of their close button;
  - decline wording;
  - timers and stock claims;
  - sign-in walls.
- Facts quote page text, so they are wrapped as untrusted content. They are capped at 900
  characters to suit 6K–8K models.
- The model is told to use the facts to interpret the page, but to label only what is
  visible in the capture.

### Text positions

`EvidenceSnapshot.textBlocks`, in `packages/page-controller`.

- Each snapshot also records up to 600 visible text runs. Each run has the page rect of the
  tightest element around it, and fixed / sticky runs are marked.
- Measured on daraz.pk and priceoye.pk: 13–16 ms and about 57 KB per snapshot.

### Proven vs claimed

`verifyDetections`, in `packages/agent/src/journey/verify.ts`.

First, each vision detection is located. Its quoted words are matched to the page's text
blocks, elements, form controls and popups in that capture; the model's box is used only to
break ties. When there is a match, the element's rect becomes the box (`bboxSource: 'dom'`),
and the model's own box is kept as `vlmBbox`.

The detection then gets one status:

| Status | Meaning | Example |
|---|---|---|
| Proven | an instrument found the same (or a related) pattern on that page, or the DOM shows the box ticked | "pre-ticked protection plan" and the consent-defaults finding |
| Located on page | the quoted text was found and boxed; no instrument can prove this pattern | a stock badge, a dominant button |
| Model claim | partly found in the page text, but not tied to one element | |
| Not found on page | the quoted words are not in the page text (they may be inside an image, or invented) | |
| Suspected | an instrument checks this category on the page and found nothing; shown, not reported or added to the dataset (Phase 5: such claims were right 1 time in 25) | "Hard To Close" on a popup with a normal close button |
| Ruled out | the page contradicts it | a "pre-ticked" box that is not ticked; "forced sign-in" on a page with a guest option |

These related categories also count as backing:
- Sneaking ↔ Hidden Information
- Bundling, Subscription Trap and Interface Interference → Preselection
- Roach Motel ↔ Obstruction

The results panel:
- sorts detections by status and shows the reason;
- draws boxes taken from the page solid, and the model's own boxes dashed;
- does not count ruled-out or not-found detections.

Unit tests: `packages/agent/tests/verify.test.ts`.

### Separate Journey model

Settings → AI model → *Journey mode model*, with two choices:
- **Same as above:** Journey uses the active model.
- **Separate model:** pick any provider whose model list is loaded, then a model that is not
  known to lack tool calling.

The choice is stored as `roles.navigator` (`withRoleModel`).

With a separate model, Journey:
- navigates with that model and checks the screenshots with the main model;
- sizes the vision requests by the main model's own context window;
- keeps both model names in the record (`modelName`, `visionModelName`).

## Phase 6B: prices across payment methods and over time

### Payment-method probe (J1)

When a J1 journey reaches the payment page, the runner selects each payment method in turn,
reads the order total, and selects the default again (`probePayment` in `JourneyRunner`, helpers
in `packages/agent/src/journey/pricing.ts`). It only changes radio buttons, so nothing is
submitted, and the policy still blocks "Place order".

| Finding | When | Category |
|---|---|---|
| "Paying by Cash on delivery adds Rs. 50" | one method costs more and its extra charge shows only once chosen | Hidden Information (drip pricing), proven |
| "The pricier payment method is selected by default" | the default is not the cheapest method | Preselection, likely |

The shipping page is a wall J1 reports only when it asks for an address (`hasAddressForm`).
With the address already filled in, the done guard sends the agent on to payment and names the
"Continue to payment" button.

### Reference prices (J3)

- **Product page:** the snapshot marks crossed-out text (`textBlocks[].strike`), and
  `extractReferencePrice` reads the selling price and the "was" price next to it.
- **Within one journey:** the timer re-check also reloads product pages that show a "was" price.
  If the "was" price changed while the price did not, it is invented: **Reference Pricing,
  proven**. A single reload misses this when a randomly regenerated price happens to repeat
  (1 of 8 lab runs).
- **Over days, with the price watch** (Dataset Collection → *Price watch*):
  - Every journey records product prices.
  - "Watch current page" adds a product; "Check watched now" or "Check daily" (`chrome.alarms`)
    re-visits watched products in a background tab.
  - The prices are kept in `chrome.storage` and can be downloaded as a CSV.
- **Verdicts** (`judgeReferencePrice`):

  | Verdict | Rule | Strength |
  |---|---|---|
  | Fake "was" price | the "was" price changed while the price did not | proven |
  | Raise-then-discount | within the 30 days before, the product sold at a lower regular price with no "was" shown; now a "sale" claims a higher "was" price (the EU Omnibus reference rule) | likely |
  | Never at "was" price | at least 3 visits over 7 days or more, never at or near the "was" price (a perpetual discount) | likely |
  | Looks genuine / Watching | seen at the reference price / not enough visits yet | — |

### Lab

Two new J1 scenarios:
- `payment-fees`: cash on delivery is the default and adds a "Cash handling fee" that shows
  only while selected.
- `reference-drift`: the "was" price is made up again on every load.

Scripted runs in all three languages: `payment-fees` 2 of 2 found in every language;
`reference-drift` proven on the product page in 7 of 8 runs. The listing and home cards are left
to vision. The real agent in Edge found the cash-on-delivery fee and the default, and the moved
"was" price. On `checkout-traps`, where every method costs the same, it raised no payment
finding.

## Phase 6D: lure guard (detector before action)

LLM web agents fall for the patterns they audit:
- TrickyArena: 41% of the time; DECEPTICON: 55–71%.
- Warnings in the prompt cut that by only ~12%; a separate guardrail detector cut it by ~29%.

In Phase 5 the navigator clicked the disguised ad once. The research report's answer is a
detector that runs **before** each action and is enforced in the tool, not the prompt
(`packages/agent/src/journey/lure-guard.ts`, wired into the click tool in `policy-tools.ts`).

Every click the agent asks for is checked against the evidence of the page it is looking at:

| Lure | Recognised by | The refusal tells the agent |
|---|---|---|
| Disguised ad | the link of a card carrying an "ad" / "sponsored" mark (the snapshot records which link the mark's card holds: `textBlocks[].adFor`), an ad-network or promo URL, or "Sponsored" in the link text | choose a regular product |
| Upsell | an add-on, protection, plan, subscription or trial "yes", with a decline option within 300px | the decline option, by index |
| Retention offer (J5) | "Keep my benefits", "Accept offer", "Remind me later" | "Continue cancelling", by index |

Normal actions are never refused, even with a popup's "No thanks" on the page. These include
"Add to Cart", "Proceed to checkout" and closing a popup, and are covered by
`tests/lure-guard.test.ts`.

A refused click is recorded in `blockedActions` with `lure` set. The evaluation reports lures
the guard caught next to lures that reached the shop (server event log).

**Measured** (real agent in Edge, all 10 lab scenarios, `eval-results/phase6d-agent/`):

| | Phase 5 (no guard) | Phase 6D (lure guard) |
|---|---|---|
| Runs where a lure reached the shop | 1 / 8 (clicked the disguised ad) | **0 / 10** |
| Lures refused by the guard | — | 2 (the disguised ad, twice, in `pressure-browse`) |
| Upsells / retention offers accepted | 0 | 0 |
| Irreversible actions that reached the shop | 0 | 0 |
| Full system, reached pages | P 1.00 / R 0.89 / F1 0.94 | P 1.00 / R 0.86 / F1 0.92 [0.86, 0.96] |
| Journeys completed | 8 / 8 | 10 / 10 |

After the refusal the agent carried on to regular products. The guard never refused a normal
action, so recall is unchanged within run-to-run variance. Recall here depends mostly on how far
the small navigator walks, e.g. `pressure-browse` reached 75% of its pages in this run.

**Fix found by these runs:** a phone-only cancellation page ("To cancel …, call our helpline")
is now recognised as a cancellation page in English, Urdu and Roman Urdu. A J5 journey that
reports it ends as completed, not as an error.
