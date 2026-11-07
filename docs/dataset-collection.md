# Dataset collection at scale (Phase 7)

Four parts of the Dataset Collection screen help build the dataset that Phase 8
fine-tunes on: a resumable collection queue, duplicate handling, a coverage
dashboard and a keyboard review mode.

## Collection queue

All batch collection goes through one queue, stored in IndexedDB
(`dph_collection` → `queue`):

- the crawler's results, the batch-URL dialog and auto-discover;
- the **Collection queue** card (single-page analysis, or any journey script);
- **Queue listed URLs** in Journey mode;
- the coverage dashboard's "collect with" buttons.

| Rule | Value |
|---|---|
| Work tab | one; it is reused for every item |
| Same page twice | skipped when it is already waiting, running or done in the same mode and script (the page key ignores tracking parameters, `www.`, the hash and a trailing slash) |
| Per-site pacing | at least 20 s between two visits to the same site; other sites go first |
| Failures | one retry after a minute, then *failed*; **Retry failed** puts failed items back |
| Pause | stops the item in progress; it waits again and does not count as an attempt |
| Panel closed or browser restarted | items left *running* are shown as interrupted; **Resume** carries on |

Item states: waiting, running, done, failed, skipped. Each done item records
the dataset entries it produced.

## Duplicate handling

What happens when a single page is collected again:

- **Not yet reviewed:** the new analysis replaces the earlier entry. It keeps
  the same id, and the earlier visit stays in `collection.history` as
  `replaced`.
- **Reviewed** (verified labels or status *verified*): the entry is never
  overwritten, because your boxes belong to its screenshots. The visit is only
  noted, as `kept-reviewed`.
- **Journey pages** are always stored, because each has its place in a flow.

Every stored entry gets `collection.pageKey` and `collection.fingerprint`. The
fingerprint is a 64-bit difference hash of the first screenshot.

**Find duplicates** (in the coverage card) looks for entries that are already
in the dataset twice:

- matching page keys, or
- screenshots within a Hamming distance of 4 on the same site.

Each group keeps the reviewed entry, or else the newest. The groups are shown
before anything is removed, and nothing is deleted without your confirmation.

## Coverage dashboard

The dashboard shows:

- the number of pages, sites and reviewed pages;
- the language mix (English, Urdu, Roman Urdu, mixed);
- the page types: from journey milestones, or else guessed from the URL;
- the labels per category against a target (30 by default; you can change
  it). Reviewed pages count accepted human labels; other pages count model
  labels;
- example entries for each category.

**What to collect next** lists the categories below target, emptiest first,
with:

- the page types where each category usually appears;
- the journey scripts that look for it. A button queues the script on the
  Pakistani shop list.

## Keyboard review

| Key | Action |
|---|---|
| A / R | accept / reject the selected label (moves on) |
| ↑ / ↓ | previous / next label |
| Shift+A | accept all; on a page without labels, mark it reviewed (no dark pattern) |
| E | edit the box; the edited label counts as accepted |
| N / P | save the page, go to the next / previous one |

Labels are listed strongest evidence first:

1. proven and instrument labels;
2. located labels (grounded, DOM boxes);
3. claims;

and by confidence within each level.

You can filter by unreviewed pages, category, site and language. A counter
shows your progress.

How decisions are saved as `verified_labels`:

- accepted labels are the ground truth;
- rejected labels are kept with `verified: false` and become negatives in the
  release;
- a page becomes *verified* once every label on it has a decision.

## Code

| Part | Where |
|---|---|
| Queue rules, page key | `packages/dataset/src/collection/queue.ts` |
| Duplicate groups, dHash | `packages/dataset/src/collection/dedupe.ts` |
| Coverage, page types | `packages/dataset/src/collection/coverage.ts` |
| Review order | `packages/dataset/src/collection/review.ts` |
| Queue store + runner | `apps/chrome-extension/src/utils/collectionQueue.ts` |
| Save rules, fingerprints, clean-up | `apps/chrome-extension/src/utils/datasetDedupe.ts` |
| Single-page analysis (shared) | `apps/chrome-extension/src/utils/pageAnalysis.ts` |
| Cards | `apps/chrome-extension/src/extension/dataset-collection/{CollectionQueueCard,CoverageCard,KeyboardReview}.tsx` |

Tests: `packages/dataset/tests/{queue,dedupe,coverage,review}.test.ts`.

## Checked in Edge

These checks ran in the real extension build in Edge, against the evaluation
lab. The three cards were mounted on an extension page, so no admin sign-in
was needed.

- **Queue and restart.**
  - Queued 4 single pages plus a copy of one with `?utm_source=fb`. The copy
    was skipped: "4 added, 1 already in the queue".
  - The browser was closed while the queue was running, then reopened. The
    queue showed "4 pages left from an earlier run (1 interrupted)".
  - After **Resume**, all 4 pages were done. One page failed once, was retried
    after the back-off and then succeeded.
- **Journey through the queue.** J1 on `checkout-traps` finished on its first
  attempt and added 7 pages to the dataset.
- **Collecting a page again.** A page that had not been reviewed was
  replaced: same entry id, one history row `replaced`, and the dataset still
  had the same number of entries.
- **Coverage and duplicates.** The coverage card listed the pages, sites,
  languages and page types, plus 19 categories below target. Find duplicates
  found no groups.
- **Keyboard review.** On a page with 2 labels, Shift+A then N saved the page
  as `verified` with 2 verified labels.

The lab's home pages are mostly English page chrome, so the language mix
reads as English there. The Urdu and Roman Urdu text is in the planted
patterns.
