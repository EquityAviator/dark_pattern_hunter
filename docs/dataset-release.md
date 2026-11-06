# Dataset release (Phase 6A)

**Dataset Collection → Release package** packs everything you have collected into one release, in
the format the research report recommends (§ "No public dataset combines web screenshots,
category boxes, journeys and Urdu"). The README inside the zip is a datasheet filled in with that
release's own numbers.

## What is in the zip

| Path | What |
|---|---|
| `annotations/coco.json` | **Master file** (COCO). YOLO labels and journey files are generated from it, so the data is never kept twice |
| `images/{train,val,test}/` | One screenshot per viewport, shared by COCO and YOLO |
| `labels/{train,val,test}/`, `data.yaml` | YOLO view (class = taxonomy id − 1) |
| `journeys/<journey_id>.json` | Ordered steps (URL, milestones, action, image ids, price-ledger row) and `cross_step_patterns`: multi-page findings such as drip pricing, linked to the images of each step |
| `splits.json` | Domain → split |
| `stats.json`, `README.md` | Counts and the datasheet |

Every annotation carries, beyond COCO:
- `dp_category`;
- `ccpa_type` and `mathur_category`: the closest India CCPA 2023 type and Mathur et al. 2019
  category, from `CATEGORY_CROSSWALK` in `packages/domain`;
- `ui_element_type`;
- `text` and `lang` (`en`, `ur`, `roman`, `mixed`);
- `label_source`: `human`, `instrument` or `vision`;
- `verification` and `verification_test`;
- `ground_truth`.

## Rules

- **Labels per screenshot:**
  - **Reviewed entries:** only the labels a person accepted (`ground_truth: true`).
  - **Other entries:** the automatic labels, i.e. instrument findings (boxed from the page)
    and vision detections that passed the evidence check. Ruled-out, not-found and suspected
    detections are already excluded when journey entries are made.
- **Dropped:** model labels below confidence 0.5, unknown categories, and boxes with nothing
  inside the image. Older category names are normalised (e.g. Forced Registration → Forced
  Action).
- **Negatives:** screenshots with no pattern are kept, so precision can be measured.
- **Splits by domain:** no shop is in two splits, so its page templates cannot leak from
  train into test (AppRay's by-app split). Domains are balanced on annotations (an
  unlabelled image weighs 0.2) towards 70 / 15 / 15. With three or more domains every split
  gets at least one. The assignment is deterministic.
- **Synthetic data is left out:** evaluation-lab pages (`*.lab.localhost`) are not part of a
  release.
- **Licence:** annotations are CC BY 4.0. Screenshots remain the sites' copyright and are
  shared for non-commercial research. Mathur's GPL strings are not included.

## Code

| Where | What |
|---|---|
| `packages/dataset/src/release/` | `buildRelease` (pure: inputs → files), `cocoToYolo`, `assignSplits`, `datasheet`; tests in `packages/dataset/tests/release.test.ts` |
| `apps/chrome-extension/src/utils/datasetRelease.ts` | Dataset Collection entries → release inputs; zipping |
| `packages/domain` | `CATEGORY_CROSSWALK`, `CCPA_TYPES`, `MATHUR_CATEGORIES`, `detectLanguage` |

## Checked on real captures

A release built from the 8 saved agent journeys (with the lab exclusion switched off for the
test) gave:
- 48 images, 47 annotations, 8 journeys with 15 cross-step patterns;
- every PNG's size equal to its COCO entry;
- YOLO lines equal to annotations;
- all boxes inside their images;
- all journey links to existing images;
- annotations split 36 / 5 / 6 across train, val and test.

In Chrome, the extension path turned 11 journey entries into a 1.7 MB zip.

The existing single-format exports (COCO, YOLO, UI-TARS, training JSON, bundle) are unchanged.
