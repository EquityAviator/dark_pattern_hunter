/**
 * README.md of a release: a datasheet (Gebru et al., "Datasheets for
 * Datasets") filled in with the release's own numbers.
 */
import type { CocoMaster } from './build.js';
import type { ReleaseOptions, ReleaseStats } from './types.js';

function table(head: string[], rows: (string | number)[][]): string {
  const line = (c: (string | number)[]) => `| ${c.join(' | ')} |`;
  return [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n');
}

const sorted = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]);

export function datasheet(coco: CocoMaster, s: ReleaseStats, options: ReleaseOptions): string {
  const ccpa = (name: string) => coco.categories.find((c) => c.name === name)?.ccpa_type ?? '—';
  return `# ${options.name ?? 'Dark Pattern Hunter dataset'} — v${options.version}

Screenshots of Pakistani e-commerce pages with **element-level boxes for 19 dark-pattern
categories**, labels in English, Urdu and Roman Urdu, and **linked multi-page journeys**
(checkout, sign-up, cancellation). Made with the Dark Pattern Hunter browser extension.

| | |
|---|---|
| Images | ${s.images} (${s.negatives} without any pattern) |
| Annotations | ${s.annotations} |
| Human-reviewed images | ${s.reviewedImages} |
| Sites (domains) | ${s.domains} |
| Journeys | ${s.journeys}, with ${s.crossStepPatterns} cross-step patterns |
| Taxonomy | DPH ${coco.info.taxonomy_version as string} (19 categories) |

## Files

| Path | What |
|---|---|
| \`annotations/coco.json\` | **Master file** (COCO). Every other label file is generated from it |
| \`images/{train,val,test}/\` | Screenshots, one per viewport |
| \`labels/{train,val,test}/\` | YOLO labels (class = category id − 1), generated from the master |
| \`data.yaml\` | YOLO dataset file |
| \`journeys/*.json\` | One file per journey: ordered steps (URL, milestones, action, image ids, price-ledger row) and \`cross_step_patterns\` linked to the images of each step |
| \`splits.json\` | Domain → split |
| \`stats.json\` | All counts in this README |

### Annotation fields (beyond COCO)

| Field | Meaning |
|---|---|
| \`dp_category\` | DPH category (taxonomy 2.0) |
| \`ccpa_type\`, \`mathur_category\` | Closest India CCPA 2023 type and Mathur et al. 2019 category (\`null\`: none) |
| \`ui_element_type\` | checkbox, popup, timer, price, button, badge or text |
| \`text\`, \`lang\` | Quoted page text and its language (\`en\`, \`ur\`, \`roman\`, \`mixed\`) |
| \`label_source\` | \`human\` (reviewed in the extension), \`instrument\` (deterministic DOM / flow measurement) or \`vision\` (vision-language model) |
| \`verification\` | \`human-verified\`; for instruments \`proven\` / \`likely\`; for vision the evidence check: \`proven\` (an instrument backs it), \`grounded\` (located on the page), \`claim\` |
| \`verification_test\` | The instrument that set it (e.g. \`consent-defaults\`, \`price-ledger\`) |
| \`ground_truth\` | \`true\` only for human-reviewed labels |

Images carry \`url\`, \`domain\`, \`split\`, \`captured_at\`, \`scroll_y\`, \`device_pixel_ratio\`, \`lang\`
and, for journey pages, \`journey_id\`, \`journey_step\` and \`milestones\`.

## Composition

### Categories

${table(
  ['Category', 'Annotations', 'CCPA 2023 type'],
  coco.categories.map((c) => [c.name, s.perCategory[c.name] ?? 0, ccpa(c.name)])
)}

### Sources and verification

${table(['Label source', 'Annotations'], sorted(s.perSource))}

${table(['Verification', 'Annotations'], sorted(s.perVerification))}

### Page language

${table(['Language', 'Images'], sorted(s.perLanguage))}

### Splits (by domain — no site is in two splits)

${table(
  ['Split', 'Images', 'Annotations', 'Domains'],
  (['train', 'val', 'test'] as const).map((k) => [k, s.perSplit[k]?.images ?? 0, s.perSplit[k]?.annotations ?? 0, s.perSplit[k]?.domains ?? 0])
)}

Images without labels are kept on purpose (same-site negatives), so precision can be measured.

## Collection

- Pages were captured by the Dark Pattern Hunter extension: single-page scans (one image per
  viewport) and Journey mode, where a constrained browser agent walks a flow (product → cart →
  checkout → payment, sign-up, cancellation) and captures each milestone page. Journeys never
  order, pay, submit forms or confirm cancellations.
- **Instrument** labels come from deterministic measurements of the page code (pre-ticked boxes,
  close-button size, prices across steps, countdown re-checks); their boxes are page elements.
- **Vision** labels come from a vision-language model. They are included only if not ruled out
  by the evidence check, at confidence ≥ ${options.minConfidence ?? 0.5}; boxes are the matched page
  element when one was found, otherwise the model's.
- **Human** labels were accepted by a reviewer in the extension. Rejected labels are left out.
- Evaluation-lab pages (synthetic, \`*.lab.localhost\`) are not part of the release.

Dropped while building: ${s.droppedLabels.unknownCategory} labels with an unknown category,
${s.droppedLabels.lowConfidence} below the confidence threshold, ${s.droppedLabels.badBox} with an
empty box; ${s.excludedImages} images excluded.

## Uses

Training and evaluating dark-pattern detectors and localisers; studying multi-page patterns (drip
pricing, basket sneaking, obstruction) through \`journeys/\`; cross-dataset work through
\`mathur_category\` and \`ccpa_type\`. Model-made labels (\`ground_truth: false\`) are weak
supervision; evaluate on \`ground_truth: true\` labels.

## Distribution

- **Annotations** (everything except \`images/\`): CC BY 4.0.
- **Screenshots** remain the copyright of the captured websites; they are shared for
  non-commercial research. Review images for personal data before publishing.
- Mathur et al.'s strings (GPL-3.0) are **not** included, so this release can stay CC BY 4.0.

## Citation

Dark Pattern Hunter dataset v${options.version} (${String(coco.info.date_created).slice(0, 10)}).
`;
}
