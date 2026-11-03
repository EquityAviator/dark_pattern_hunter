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
4. **Export** saves the journey record (steps, actions, agent memory, evidence snapshots,
   base64 screenshots) as JSON.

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

## Status

Phase 1 (this): navigation, policy, milestone detection, clean captures, export.
Next: run detection on captured states, instruments (price ledger, cart diff, consent
defaults, popup registry, step counter, gate detector, timer probe), flow analyzer and
journey prompt, IndexedDB storage and dataset export of journeys.
