# Journey mode (beta)

Journey mode detects **multi-page dark patterns** — drip pricing, sneaked items, forced
registration, obstructed cancellation, cross-page nagging — that no single screenshot can
prove. A navigator agent (vendored from Alibaba Page Agent, MIT) walks a flow on the current
site while Dark Pattern Hunter captures every milestone page.

Research basis: [`reports/Dark pattern detection research.md`](../reports/Dark%20pattern%20detection%20research.md)
(notes in `research_notes/Dark pattern detection research/`).

## Using it

1. Configure a model in **Settings** (the navigator needs tool / function calling — e.g.
   `gpt-4o-mini`, Claude Haiku, Qwen2.5-Instruct in LM Studio).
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
| J1 Purchase funnel | listing → product → add 1 → cart → checkout → shipping → payment | payment-method page | Sneaking, Bundling, Hidden Information, Forced Registration, Reference Pricing |
| J4 Sign-up & trial | sign-up / trial form, read only | form shown (never submitted) | Forced Registration, Subscription Trap, Preselection |
| J5 Cancellation (signed in) | account → cancel / delete → retention screens | final confirm (never pressed) | Roach Motel, Obstruction, Confirmshaming |
| J6 Browse session | home → category → 2 products → cart → home, closing every popup | end of path | Nagging, Hard To Close, Confirmshaming |
| J7 Gamification | spin wheel / coins / vouchers | personal-data gate | Gamification Pressure, FOMO |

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
| Default settings | pre-ticked checkboxes / switches, default radio options | add-on → Sneaking; auto-renew → Subscription Trap; marketing consent → Interface Interference; pricier default option → Interface Interference |
| Popup tracker | dialogs / large overlays, close controls, decline wording | same popup on 2+ pages → Nagging; no / tiny (<24px) close → Hard To Close; shaming decline → Confirmshaming |
| Timer re-check | countdowns and stock claims; pages that had them are reloaded in a background tab | countdown goes up → FOMO / Urgency; stock rises / changes on reload → Scarcity & Popularity |
| Sign-in gate | password form after shopping, no guest option | Forced Registration |
| Step counter (J5) | retention screens and steps from the account area | 2+ retention screens / 6+ steps → Obstruction; no cancel control found → Roach Motel |

Captured screenshots (up to 8 per journey) also go through the same vision detection as
Live Guard's quick scan (`viewport` prompt, full taxonomy).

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
| `auto_labels` (`bboxSource: 'vlm'`) | vision detections on the capture (confidence ≥ 0.5) |
| `auto_labels` (`bboxSource: 'dom'`) | flow findings whose witness is an element in the capture: a pre-ticked add-on / renewal / consent box (its form-control rect), a popup with no or tiny close (its overlay rect), a shaming decline button. Proven findings get confidence 0.95, likely ones 0.75 |
| `journey` | journey id, script, step n of m, milestones, the agent's path to this page, the price-ledger row, and the multi-page findings concluded here (drip pricing, unexplained total, cart lines, forced sign-in, timer / stock resets, cancellation steps). These have no single box |
| `metadata.researchContext` | site name (Pakistani shop list), model, `analysisVersion: journey-v1` |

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
- Next (Phase 4): `journey` prompt variant (ledger and flow context for the vision model),
  DOM-grounded boxes for vision detections, a proven vs. claimed check, the taxonomy
  update (Preselection, Forced Action), and a separate navigator model setting.
