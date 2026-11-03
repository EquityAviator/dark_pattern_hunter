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
5. **Export** saves the journey record (steps, actions, agent memory, evidence snapshots,
   instrument readings, findings, base64 screenshots) as JSON.

### Small local models (6K–8K context)

The runner reads the model's loaded context length (LM Studio `/api/v0/models`, vLLM
`/v1/models`) and fits the prompt to it. Its plan is shown above the timeline.

| Context | Mode | Navigator prompt | History | Page text per step |
|---|---|---|---|---|
| ≤ 12K tokens (e.g. 6144 / 8192 on a 6–8 GB GPU) | compact | short system prompt (~1.6K chars), short rules, no `ask_user` / `scroll_horizontally` / `close_tab` tools | last 3 steps | ≥ 5K chars at 6K, ≥ 11K chars at 8K |
| > 12K tokens | full | upstream prompt and all tools | last 12 steps | up to 40K chars |

Clickable lines are kept before plain text when the page is cut. If the server still
reports an overflow, the request is re-sent with half the page. Vision detection on the
captures sends at most 1,200 characters of page text in compact mode. Load the model with
at least 6144 context; 8192 gives the agent noticeably more of each page.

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
| `apps/chrome-extension/src/agent` | ported tab / remote-page controllers, `MultiPageAgent`, `JourneyRunner` |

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

## Status

- Phase 1: navigation, policy, milestone detection, clean captures, export.
- Phase 2: model-error fixes (context budget with a compact mode for 6K–8K models, readable errors), instruments, flow analyzer,
  timer re-check, vision detection on captures, results panel.
- Next: IndexedDB storage of journeys and dataset export, Dataset-collection journey mode,
  `journey` prompt variant that gives the vision model the ledger and flow context.
