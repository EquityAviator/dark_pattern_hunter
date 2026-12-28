# UI redesign: integration of the "Research workspace" prototype

This document covers how the prototype from
`Dark-Pattern redesign UI.zip` (a Vite + Tailwind + lucide-react mock) was
integrated into the existing side-panel extension.

- The **prototype** is the reference for the visual design.
- The **existing code** is the reference for behaviour.

## 1. Existing extension (what the UI sits on)

| Part | Where | Role |
|---|---|---|
| Side panel page | `static/manifest.json` → `side_panel.default_path: index.html`. `src/index.tsx` → `App` → `PlaygroundPopup` | The only UI entry point. The extension has no popup or options page. The toolbar button opens the side panel (`worker.ts`). |
| Navigation | `src/extension/popup/index.tsx` | A hamburger dropdown with three modes, persisted in `localStorage['dph-popup-mode']`. Access is gated by role: **admin** sees Dataset, Live Guard and Settings; **user** and **guest** see Live Guard and Settings. |
| Roles and auth | `src/lib/auth.ts` (Supabase) | Provides `restoreSession`, `getUserRole`, sign-in / sign-up / Google / reset / sign-out. Settings is the only place to sign in. |
| AI configuration | `@darkpatternhunter/configuration` (`dph-ai-*` in `chrome.storage.local`) | `loadAISettings`, `assessAISettings`, `useAIReadyState` / `useGlobalAIConfig`. The UI is ModelSettingsCard and JourneyModelSection. |
| Live Guard | `extension/live-guard/*` | `LiveGuardController` handles the scan, highlights, restore and focus. `useLiveGuard` holds the state. The view has a Quick-scan / Journey switch, an EN / اردو toggle, a progress timeline and a list of detections with counter-measures. Journey mode is `extension/journey/JourneyPanel` (scripts, vision option, history, results). |
| Dataset collection | `extension/dataset-collection/index.tsx` (2,367 lines) | Holds all state and handlers: analyse the current page, batch URLs, auto-crawl with a progress modal, statistics, pattern filter, entry list, nine exports, clear, delete, label review modal and bounding-box editor modal. It also mounts six cards: CollectionQueue, Coverage, KeyboardReview, JourneyBatch, PriceWatch and Evaluation. |
| Storage | `utils/datasetDB.ts` (IndexedDB), journey store, price history | Exports read the whole database. |
| Background | `scripts/worker.ts` | Side-panel behaviour, auth hydration, screenshots, page control, tab control and the price-watch alarm. |
| Content script | `scripts/guard-highlighter.ts` | Live Guard overlays and the page controller used by journeys. |

## 2. Prototype analysis

The prototype has 5 screens: Dataset collection (overview), Live guard,
Settings, Manual review and Exports. It also has a help modal, an account menu,
an annotation editor and toasts. Below 760 px its layout becomes a phone layout
with a slide-in sidebar. The side panel (about 360–500 px wide) always uses
this layout.

**Mock or visual-only parts, and how each was handled:**

| Prototype element | Handling |
|---|---|
| All metrics, pattern counts, findings, signals, and the "+12.4%" trends | Replaced with values computed from the dataset. A trend shows "N this week" from entry timestamps. |
| "Researcher plan 8,492 / 10,000 scans" | No plan or quota exists. Replaced with the **active AI model** card, which links to Settings → AI model. |
| "Alex Morgan" user and account menu items (plan, usage, API access) | Replaced with the real signed-in e-mail and role, or Guest. Menu actions: Account settings, AI model, Sign out or Sign in. |
| "All systems ready" | Shows the real AI readiness: model configured or not. |
| Live guard scan (`setTimeout`), score ring, signals | Use the real `LiveGuardController` scan, progress log and detections. |
| Review queue, form, accept / reject, history, fake browser | The queue is the real entries. Label decisions use the existing `LabelReviewPanel` and `KeyboardReview`. The preview is the real screenshot. History is built from real entry fields. "Edit boxes" opens Label review, which has a per-label Edit Box. |
| Exports: JSON / CSV / JSONL picker, status filter, export history | Replaced with the nine real export formats. The status filter is not shown: the existing exporters always export the whole database, so a filter would be fake. Export history is not shown: no history is recorded. |
| Settings: Privacy and Notifications toggles, OpenRouter / OpenAI cards | These settings do not exist in the product, so they are not shown. AI provider uses the real `ModelSettingsCard`, which has its own provider registry. |
| Help topics and keyboard shortcuts | Rewritten to describe the real workflows. The prototype's ⌘K / ⌘E shortcuts do not exist and are not listed. |
| `lucide-react` icons, Tailwind | `@ant-design/icons` is used instead (already a dependency), so no new package. Tailwind is not needed: the prototype's look comes from its own CSS. |

## 3. Feature preservation matrix

| Existing feature | Existing implementation | New UI location | Change | Status |
|---|---|---|---|---|
| Role-gated navigation | `popup/index.tsx` modes | Sidebar or drawer (`shell/AppShell`). Only the items allowed for the role are shown. | New shell, same gating | Preserve and adapt |
| Mode persistence | `localStorage['dph-popup-mode']` | Same key. Old values map: `dataset` → `overview`. | Values extended | Preserve and adapt |
| AI model badge | Tag in the nav bar | Status in the top bar, plus a model card at the bottom of the sidebar | Presentation | Preserve and adapt |
| Configuration-required alert | Dataset `Alert` | Banner on every dataset screen | Presentation | Preserve and adapt |
| Statistics: websites, patterns, prevalence, PK e-commerce | Dataset `Statistic` row | Overview metric cards, plus "Labels verified" | Presentation, real data | Extend |
| Pattern counts | Tags | Overview "Pattern distribution" bars | Presentation | Preserve and adapt |
| Filter by pattern | `Select` | Overview "Filter dataset" panel, with review-status pills and more filters (date range, minimum confidence) over real entries | Extended | Extend |
| Entry list: page, URL, time, patterns, severity, location, description, evidence, confidence, bbox, journey tags, status, delete, manual label | Paginated `List` of cards | Overview "Recent findings" table (opens the entry in Review). The full detail is under Review → Details. | Presentation | Preserve and adapt |
| Analyse current page | Button | Collect hero, plus the Overview header action | Presentation | Preserve and adapt |
| Batch (manual URLs) | Modal | Collect → "Batch & crawl" panel | Presentation | Preserve and adapt |
| Auto crawl, crawl modal, live crawl card, stop | Modal and card | Collect → panel and progress card (modal kept) | Presentation | Preserve and adapt |
| Batch progress | Card with Progress | Collect → progress panel | Presentation | Preserve and adapt |
| Collection queue | `CollectionQueueCard` | Collect | Restyled | Preserve and adapt |
| Journey batch | `JourneyBatchCard` | Collect | Restyled | Preserve and adapt |
| Coverage | `CoverageCard` | Overview, below the distribution | Restyled | Preserve and adapt |
| Label review (accept / reject per label) | Modal `LabelReviewPanel` | Review → "Label review" tab, inline | Presentation | Preserve and adapt |
| Keyboard review | `KeyboardReview` card | Review → "Keyboard review" tab | Presentation | Preserve and adapt |
| Bounding-box editing | Per-label **Edit Box** in `LabelReviewPanel`, and **E** in `KeyboardReview` | Review → Label review (and "Edit boxes" on the evidence preview, which opens it) | Presentation | Preserve and adapt |
| Stitched full-page box editor | `StitchedBboxEditor` modal (`handleEditBboxes`). **No control opened it before the redesign.** | Left as is, still unreachable. | None | Unchanged (see §6) |
| Delete entry | Button on each card | Review toolbar | Presentation | Preserve and adapt |
| Exports: training JSON, full JSON, text JSONL, bundle ZIP, UI-TARS, COCO, YOLO, annotated images, release package | Nine buttons | Exports screen: one card per format with an export action | Presentation | Preserve and adapt |
| Clear all | Button | Exports → "Danger zone" | Presentation | Preserve and adapt |
| Price watch | `PriceWatchCard` | Research tools screen | Restyled | Preserve and adapt |
| Evaluation (lab and gold) | `EvaluationCard` | Research tools screen | Restyled | Preserve and adapt |
| Live Guard quick scan, clear, EN / Urdu, progress, detections with hover focus and counter-measures | `LiveGuardView` | Live guard: hero with the scan button, a "Latest detection" panel with score ring, expandable signal cards (hover still focuses the overlay) | New presentation | Preserve and adapt |
| Journey mode (all journey UI) | `JourneyPanel` (unchanged inside) | Live guard → "Journey (beta)" tab | Restyled container only | Preserve |
| Account: sign in / up / Google / reset / sign out | `Settings` and `AuthSlideForms` | Settings → Account tab, and the account menu | Presentation | Preserve and adapt |
| AI model settings and journey model | `ModelSettingsCard` | Settings → AI model tab | Restyled container | Preserve |
| Limited-account notice | `Settings` | Settings → AI model tab | Presentation | Preserve |
| Help | — | Help modal with real workflows | New | Missing from prototype content; written |

No feature was removed.

## 4. Integration plan (as implemented)

1. **Design tokens and global styles** (`extension/shell/`):
   - the prototype stylesheet, ported;
   - an antd theme with the same palette, fonts and radii, so the existing antd
     components inside each screen match the new look;
   - small overrides for antd cards and tabs inside the shell.
2. **App shell** (`shell/AppShell.tsx`):
   - top bar, sidebar and drawer, account menu and help modal;
   - holds role and auth state, and the AI status, moved from `popup/index.tsx`.
3. **Dataset sections:** `DatasetCollection` keeps **all** state and handlers.
   - It takes a `section` prop (`overview | collect | review | exports | research`)
     and renders that section's view from `dataset-collection/sections/*`.
   - The component stays mounted while you move between dataset sections, so
     running crawls and batches continue.
4. **Live guard:** new presentation in `LiveGuardView`. The controller and hook
   are unchanged. `JourneyPanel` is unchanged inside, because the evaluation
   harness drives it by its labels.
5. **Settings:** an Account / AI model tab layout around the existing forms and
   cards.

## 5. What was changed

**New files** (`apps/chrome-extension/src/extension/`):

| File | Purpose |
|---|---|
| `shell/workspace.css` | The prototype stylesheet, ported. Tailwind directives were removed and generic font fallbacks added. |
| `shell/workspace-extra.less` | Side-panel scrolling, narrow-width fixes, styles for states the prototype had no data for (empty, error, offline), and antd components inside the shell. |
| `shell/theme.ts` | Design tokens and the antd theme. |
| `shell/ui.tsx` | `PageHeader`, `PanelHeader`, `Panel`, `Metric`, `NavItem`, `TabStrip`, `EmptyState`. |
| `shell/AppShell.tsx` | Top bar, sidebar or drawer, model card, user card. |
| `shell/Overlays.tsx` | Help center and account menu. |
| `shell/useWorkspaceSession.ts` | Role, e-mail and AI status (logic moved from the old shell). |
| `dataset-collection/sections/{Overview,Collect,Review,Exports,Research,types}.tsx` | The dataset screens. |

**Changed files:**
- `popup/index.tsx`: the workspace with role-gated navigation.
- `dataset-collection/index.tsx`:
  - takes a `section` prop and hands its existing handlers to the sections;
  - the review modal became the inline Review screen;
  - the old card list and button bar became the sections.
- `live-guard/LiveGuardView.tsx`: new presentation. The controller and hook are unchanged.
- `live-guard/index.tsx`: passes an "Open settings" link.
- `settings/index.tsx`: Account / AI model tabs. The auth handlers are unchanged.
- `popup/index.less`, `dataset-collection/index.less`: the old theme was removed.
- `rsbuild.config.ts`: adds the `DPH_UI_PREVIEW_ROLE` define (see §7).

**Unchanged:** the background worker, content script, manifest and permissions,
storage, exporters, detection, journeys, `JourneyPanel`, `ModelSettingsCard`,
`LabelReviewPanel`, `KeyboardReview`, `CoverageCard`, `CollectionQueueCard`,
`JourneyBatchCard`, `PriceWatchCard` and `EvaluationCard`. Embedded cards lose
only their own header, because the workspace panel gives them one.

**No new dependencies.** Icons are from `@ant-design/icons`. The fonts
(DM Sans, Space Grotesk) load from Google Fonts and fall back to system fonts
when offline.

**Behaviour fix found during the migration:** the old shell checked the role
before the role had loaded. Everyone looked like a guest for a moment, so an
admin's saved screen was overwritten with Live Guard on every open. The fallback
now waits for the role.

## 6. Decisions

- **Stitched bounding-box editor not wired.** It saves boxes in stitched
  full-page coordinates and marks the entry verified. The rest of the dataset
  uses per-section coordinates (`viewport_screenshots[i]`), and this path had
  never run. Box editing already works per label in Label review and with **E**
  in Keyboard review, so "Edit boxes" opens Label review instead.
- **No status filter on Exports.** Every exporter writes the whole database. A
  filter would need exporter changes, and those would change the dataset
  release.
- **No Privacy or Notifications settings.** The product has no such settings,
  and adding toggles that do nothing was ruled out.
- **The Live guard / Journey switch keeps the labels "Quick scan" and
  "Journey (beta)"**. The evaluation harness (`apps/eval-lab/scripts/agent-eval.cjs`)
  clicks these labels.

## 7. Verification

Builds and checks:
- `tsc --noEmit` passes.
- `nx run chrome-extension:build` passes.
- Biome lint on all new and changed UI files passes.

Browser checks ran in Microsoft Edge with the built extension, at side-panel
width (420×860) and desktop width (1280×800). The scripts are kept outside the
repository.

| Check | Build | Result |
|---|---|---|
| Guest gets only Live guard and Settings | production | pass |
| A saved admin screen falls back to Live guard, and the fallback is saved | production | pass |
| Harness path: Journey (beta) → script select (J6) → vision checkbox → Start journey | production | pass |
| Drawer, Settings tabs, limited-account notice, account menu (Guest), help modal (admin topics hidden) | production | pass |
| Admin navigation (7 screens) | preview | pass |
| Metrics and badge from real entries | preview | pass |
| Distribution bar and status pill filter the table | preview | pass |
| A table row opens that entry in Review | preview | pass |
| Accept and save labels: the entry is verified, counts and badge update | preview | pass |
| Findings, History and Keyboard review tabs | preview | pass |
| Delete removes the entry from IndexedDB | preview | pass |
| Collect, Exports (9 actions enabled), Research tools | preview | pass |
| Page errors on every screen | both | none |
| Horizontal overflow at 420 px and 1280 px | preview | none |

The **preview build** (`DPH_UI_PREVIEW_ROLE=admin` at build time) forces the
admin role, so the dataset screens can be checked without signing in. Release
builds define it as an empty string, and the real Supabase role is used.

## 8. Limitations and open items

- **Live guard scan, page analysis, crawls and exports were not run end to end
  in this check.** LM Studio returned no chat models at the time, and exports
  open save dialogs. These handlers are unchanged code; only the buttons that
  call them are new.
- The extension has no unit-test setup, so the redesign is covered by the
  browser checks above, not by unit tests.
- `LabelReviewPanel`, `KeyboardReview` and the other embedded cards keep their
  own antd layouts. They are themed and made to fit the narrow panel, but not
  redrawn in the prototype's style.
- The Google Fonts stylesheet needs network access. Offline, the panel uses
  system fonts.

## 9. Simplify-and-polish pass

This pass followed the design guidance used for this project: plain copy, and
structure only where it carries meaning. It avoids generic generated-UI habits:
a "safe" display face, emoji section markers, slogan headers, decorative
numbering, and shadows on every block.

**Copy**
- Screen titles are the screens' names: Dataset, Collect, Live guard,
  Settings, Review, Export, Research tools. The slogans and eyebrow labels are
  gone. At most one short line sits under a title.
- The long explanations in the collection queue, journey batches, price watch
  and the journey panel are now one or two sentences. The journey's full agent
  goal moved under "Procedure & research basis".
- Emoji markers were removed from the label review and crawl dialogs.
- Repeated text was removed:
  - Review: the panel title, URL and instruction box, and the key-hint line.
  - Settings: the second "Login" heading and the footer note.
  - The Overview "Ready to export?" panel.
  - The extra toolbar row that repeated the page title.

**Layout**
- Overview: the four large number tiles became one compact stats strip. The
  separate filter panel became a filter bar on the Findings table. The 01/02/03
  ranks were removed.
- Live guard: the large hero with animated rings and the three info boxes
  became one scan card (current tab, Scan page, language, Clear highlights),
  with Results below. Model status appears once, in the top bar.
- Collect and Export use the same compact card for their main action. Export
  lists the other eight formats as rows.
- The menu button moved into the top bar. On narrow widths the model status
  shows as its dot, with the name in a tooltip.

**Visual system**
- One type family, DM Sans with its optical-size axis, replaces Space Grotesk.
- Panels are flat with a 1 px border. Shadows are kept for floating layers
  (menus, dialogs).
- Buttons use medium weight and no glow.
- antd theme tokens now style the dropdowns, inputs, tags, alerts, collapses
  and checkboxes inside the embedded tools, which previously kept antd's
  defaults: hover and selection tints, option padding, focus ring, disabled
  state, and fonts in portalled dropdowns.
- Keyboard focus shows on every control. Motion stops under
  `prefers-reduced-motion`. The help and account menus are native
  `<dialog open>` elements.

**Re-verified** after the pass:
- type check, build and Biome lint pass;
- 19 of 19 admin checks pass;
- 13 of 13 guest checks pass;
- the exact eval-harness steps pass: Journey (beta) → J6 → vision checkbox;
- no page errors, and no unclipped horizontal overflow at 420 px or 1280 px.

**Screen heights at 420 px, before → after:**

| Screen | Before | After |
|---|---|---|
| Overview | 2,085 px | 1,349 px |
| Live guard | 1,427 px | one screen |
| Export | 2,265 px | one screen |
| Review | 1,326 px | 951 px |
