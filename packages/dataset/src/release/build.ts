/**
 * @darkpatternhunter/dataset — the release package (Phase 6).
 *
 * One master file and everything else derived from it, as the research report
 * recommends ("export YOLO txt by script so the data is never maintained
 * twice"):
 *
 *   annotations/coco.json        COCO master: images, annotations, categories,
 *                                with DPH fields on every annotation
 *   images/<split>/<name>.<ext>  one file per screenshot (shared by COCO and YOLO)
 *   labels/<split>/<name>.txt    YOLO labels, generated from the COCO master
 *   data.yaml                    YOLO dataset file
 *   journeys/<journey_id>.json   ordered steps + cross-step patterns
 *   splits.json                  domain → split (no domain in two splits)
 *   stats.json, README.md        counts and the datasheet
 *
 * Splits are by domain, following AppRay's by-app split, so one shop's
 * templates never leak between train and test.
 */
import {
  CATEGORY_CROSSWALK,
  DARK_PATTERN_TAXONOMY,
  TAXONOMY_ENTRIES,
  TAXONOMY_VERSION,
  detectLanguage,
} from '@darkpatternhunter/domain';

import { datasheet } from './datasheet.js';
import type { ReleaseFile, ReleaseImageInput, ReleaseJourneyInput, ReleaseLabelInput, ReleaseOptions, ReleaseStats } from './types.js';

export type Split = 'train' | 'val' | 'test';

export interface CocoImage {
  id: number;
  file_name: string;
  width: number;
  height: number;
  url: string;
  domain: string;
  site_name?: string;
  split: Split;
  captured_at: string;
  scroll_y?: number;
  device_pixel_ratio?: number;
  step_label?: string;
  lang: string;
  entry_id: string;
  viewport_index: number;
  reviewed: boolean;
  has_labels: boolean;
  journey_id?: string;
  journey_step?: number;
  milestones?: string[];
}

export interface CocoAnnotation {
  id: number;
  image_id: number;
  category_id: number;
  bbox: [number, number, number, number];
  area: number;
  iscrowd: 0;
  dp_category: string;
  ccpa_type: string | null;
  mathur_category: string | null;
  ui_element_type: string;
  text: string;
  lang: string;
  label_source: string;
  verification: string;
  verification_test?: string;
  ground_truth: boolean;
  confidence?: number;
  severity?: string;
  description?: string;
  location?: string;
  model?: string;
}

export interface CocoMaster {
  info: Record<string, unknown>;
  licenses: { id: number; name: string; url?: string }[];
  categories: { id: number; name: string; supercategory: string; ccpa_type: string | null; mathur_category: string | null }[];
  images: CocoImage[];
  annotations: CocoAnnotation[];
}

const DEFAULT_EXCLUDE = /(^|\.)localhost$|^127\.0\.0\.1$|^\[::1\]$/i;

/** Hostname without "www.", or the raw string when it is not a URL. */
export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return 'unknown';
  }
}

/** FNV-1a: a stable, seedless hash for deterministic split order. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * Domain → split, balanced on a weight per domain (the builder uses
 * annotations, plus a little per image). Heaviest domains go first, each to
 * the split furthest below its target share (ties broken by a stable hash), so
 * the result is balanced and reproducible. With three or more domains no split
 * is left empty: an empty split takes the lightest domain of the largest one.
 */
export function assignSplits(
  weightPerDomain: Record<string, number>,
  ratios: { train: number; val: number; test: number } = { train: 0.7, val: 0.15, test: 0.15 }
): Record<string, Split> {
  const domains = Object.keys(weightPerDomain).sort(
    (a, b) => weightPerDomain[b] - weightPerDomain[a] || hash(a) - hash(b) || a.localeCompare(b)
  );
  const total = domains.reduce((n, d) => n + weightPerDomain[d], 0) || 1;
  const order: Split[] = ['train', 'val', 'test'];
  const have: Record<Split, number> = { train: 0, val: 0, test: 0 };
  const out: Record<string, Split> = {};
  for (const d of domains) {
    const split = order.reduce((best, s) => (ratios[s] * total - have[s] > ratios[best] * total - have[best] ? s : best));
    out[d] = split;
    have[split] += weightPerDomain[d];
  }
  if (domains.length >= 3) {
    for (const empty of order.filter((s) => !Object.values(out).includes(s))) {
      const donor = order.reduce((best, s) => (have[s] > have[best] ? s : best));
      const lightest = domains.filter((d) => out[d] === donor).sort((a, b) => weightPerDomain[a] - weightPerDomain[b])[0];
      if (!lightest || domains.filter((d) => out[d] === donor).length < 2) continue;
      out[lightest] = empty;
      have[donor] -= weightPerDomain[lightest];
      have[empty] += weightPerDomain[lightest];
    }
  }
  return out;
}

/** What kind of interface element a label points at (B4E2-compatible names). */
export function uiElementType(category: string, text: string): string {
  if (category === 'Preselection' || /check(ed)?\s*box|ticked|pre-?selected/i.test(text)) return 'checkbox';
  if (category === 'Nagging' || category === 'Hard To Close' || /popup|modal|overlay|dialog/i.test(text)) return 'popup';
  if (/\b\d{1,2}\s*:\s*\d{2}(\s*:\s*\d{2})?\b/.test(text) || category === 'FOMO / Urgency') return 'timer';
  if (/(rs\.?|pkr|₨|\$|€|£)\s*\d/i.test(text) || ['Reference Pricing', 'Hidden Information', 'Sneaking'].includes(category)) return 'price';
  if (['False Hierarchy', 'Confirmshaming', 'Forced Action', 'Obstruction', 'Roach Motel'].includes(category)) return 'button';
  if (category === 'Scarcity & Popularity' || category === 'Gamification Pressure') return 'badge';
  return 'text';
}

function extOf(dataUrl: string): string {
  return /^data:image\/jpe?g/i.test(dataUrl) ? 'jpg' : /^data:image\/webp/i.test(dataUrl) ? 'webp' : 'png';
}

/** Bytes of a base64 data URL (atob works in browsers and Node 16+). */
export function dataUrlBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Box clipped to the image; null when nothing of it is left. */
function clipBox(b: [number, number, number, number], w: number, h: number): [number, number, number, number] | null {
  if (!b.every(Number.isFinite)) return null;
  const x1 = clamp(b[0], 0, w);
  const y1 = clamp(b[1], 0, h);
  const x2 = clamp(b[0] + b[2], 0, w);
  const y2 = clamp(b[1] + b[3], 0, h);
  return x2 - x1 >= 2 && y2 - y1 >= 2 ? [Math.round(x1), Math.round(y1), Math.round(x2 - x1), Math.round(y2 - y1)] : null;
}

const defaultNormalise = (c: string): string | null =>
  (DARK_PATTERN_TAXONOMY as readonly string[]).find((t) => t.toLowerCase() === c.trim().toLowerCase()) ?? null;

/** COCO master → YOLO label files (class = taxonomy id − 1, normalised centre box). */
export function cocoToYolo(coco: CocoMaster): { path: string; data: string }[] {
  const byImage = new Map<number, CocoAnnotation[]>();
  for (const a of coco.annotations) byImage.set(a.image_id, [...(byImage.get(a.image_id) ?? []), a]);
  return coco.images.map((img) => {
    const lines = (byImage.get(img.id) ?? []).map((a) => {
      const [x, y, w, h] = a.bbox;
      const f = (n: number) => n.toFixed(6);
      return `${a.category_id - 1} ${f((x + w / 2) / img.width)} ${f((y + h / 2) / img.height)} ${f(w / img.width)} ${f(h / img.height)}`;
    });
    const name = img.file_name.replace(/^images\//, 'labels/').replace(/\.[a-z]+$/i, '.txt');
    return { path: name, data: lines.join('\n') + (lines.length ? '\n' : '') };
  });
}

export function yoloDataYaml(): string {
  return [
    '# Dark Pattern Hunter — YOLO view of annotations/coco.json (generated, do not edit)',
    'path: .',
    'train: images/train',
    'val: images/val',
    'test: images/test',
    `nc: ${TAXONOMY_ENTRIES.length}`,
    'names:',
    ...TAXONOMY_ENTRIES.map((e) => `  ${e.id - 1}: ${e.label}`),
    '',
  ].join('\n');
}

const inc = (o: Record<string, number>, k: string, n = 1) => (o[k] = (o[k] ?? 0) + n);

/** Build the release files from screenshot inputs. Pure: no I/O. */
export function buildRelease(
  inputs: readonly ReleaseImageInput[],
  options: ReleaseOptions
): { files: ReleaseFile[]; coco: CocoMaster; stats: ReleaseStats } {
  const includeNegatives = options.includeNegatives ?? true;
  const minConfidence = options.minConfidence ?? 0.5;
  const exclude = options.excludeHosts ?? DEFAULT_EXCLUDE;
  const normalise = options.normalise ?? defaultNormalise;
  const date = options.date ?? new Date().toISOString();
  const categoryId = new Map(TAXONOMY_ENTRIES.map((e) => [e.label as string, e.id]));

  const stats: ReleaseStats = {
    images: 0,
    annotations: 0,
    negatives: 0,
    reviewedImages: 0,
    journeys: 0,
    crossStepPatterns: 0,
    domains: 0,
    perCategory: {},
    perSource: {},
    perVerification: {},
    perLanguage: {},
    perSplit: {},
    droppedLabels: { unknownCategory: 0, lowConfidence: 0, badBox: 0 },
    excludedImages: 0,
  };

  // 1. Clean labels; decide which images go in.
  type Kept = { input: ReleaseImageInput; labels: (ReleaseLabelInput & { category: string; bbox: [number, number, number, number] })[] };
  const kept: Kept[] = [];
  for (const input of inputs) {
    const domain = domainOf(input.url);
    if (exclude.test(domain) || (options.reviewedOnly && !input.reviewed) || !input.dataUrl.startsWith('data:image/')) {
      stats.excludedImages++;
      continue;
    }
    const labels: Kept['labels'] = [];
    for (const l of input.labels) {
      const category = normalise(l.category);
      if (!category || !categoryId.has(category)) {
        stats.droppedLabels.unknownCategory++;
        continue;
      }
      if (l.source !== 'human' && (l.confidence ?? 1) < minConfidence) {
        stats.droppedLabels.lowConfidence++;
        continue;
      }
      const bbox = clipBox(l.bbox, input.width, input.height);
      if (!bbox) {
        stats.droppedLabels.badBox++;
        continue;
      }
      labels.push({ ...l, category, bbox });
    }
    if (!labels.length && !includeNegatives) {
      stats.excludedImages++;
      continue;
    }
    kept.push({ input, labels });
  }

  // 2. Splits by domain, balanced on annotations (an image without labels weighs 0.2),
  //    so val and test get patterns, not only pattern-free pages.
  const perDomain: Record<string, number> = {};
  for (const k of kept) inc(perDomain, domainOf(k.input.url), k.labels.length + 0.2);
  const splits = assignSplits(perDomain, options.splitRatios);
  stats.domains = Object.keys(perDomain).length;

  // 3. COCO master + image files.
  const files: ReleaseFile[] = [];
  const coco: CocoMaster = {
    info: {
      description: options.name ?? 'Dark Pattern Hunter — Pakistani e-commerce dark patterns (screenshots, element boxes, journeys)',
      version: options.version,
      year: Number(date.slice(0, 4)),
      date_created: date,
      taxonomy_version: TAXONOMY_VERSION,
      contributor: 'Dark Pattern Hunter',
      url: '',
    },
    licenses: [
      { id: 1, name: 'Annotations: CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
      { id: 2, name: 'Screenshots: copyright of the captured websites; included for non-commercial research' },
    ],
    categories: TAXONOMY_ENTRIES.map((e) => ({
      id: e.id,
      name: e.label,
      supercategory: 'dark_pattern',
      ccpa_type: CATEGORY_CROSSWALK[e.label]?.ccpa ?? null,
      mathur_category: CATEGORY_CROSSWALK[e.label]?.mathur ?? null,
    })),
    images: [],
    annotations: [],
  };
  const imageIdOf = new Map<string, number>();
  let annId = 1;
  kept.forEach(({ input, labels }, i) => {
    const id = i + 1;
    const domain = domainOf(input.url);
    const split = splits[domain];
    const ext = extOf(input.dataUrl);
    const name = `${domain.replace(/[^a-z0-9.-]/g, '_')}_${String(id).padStart(6, '0')}`;
    const fileName = `images/${split}/${name}.${ext}`;
    const lang = detectLanguage((input.pageText ?? '').replace(/<[^>]+>/g, ' ').slice(0, 20000));
    imageIdOf.set(`${input.entryId}#${input.viewportIndex}`, id);
    coco.images.push({
      id,
      file_name: fileName,
      width: input.width,
      height: input.height,
      url: input.url,
      domain,
      ...(input.siteName ? { site_name: input.siteName } : {}),
      split,
      captured_at: new Date(input.capturedAt || Date.parse(date)).toISOString(),
      ...(input.scrollY !== undefined ? { scroll_y: input.scrollY } : {}),
      ...(input.devicePixelRatio !== undefined ? { device_pixel_ratio: input.devicePixelRatio } : {}),
      ...(input.stepLabel ? { step_label: input.stepLabel } : {}),
      lang,
      entry_id: input.entryId,
      viewport_index: input.viewportIndex,
      reviewed: input.reviewed,
      has_labels: labels.length > 0,
      ...(input.journey
        ? { journey_id: input.journey.journeyId, journey_step: input.journey.stepIndex, milestones: input.journey.milestones }
        : {}),
    });
    files.push({ path: fileName, data: dataUrlBytes(input.dataUrl) });
    stats.images++;
    inc(stats.perLanguage, lang);
    if (input.reviewed) stats.reviewedImages++;
    if (!labels.length) stats.negatives++;
    const ps = (stats.perSplit[split] ??= { images: 0, annotations: 0, domains: 0 });
    ps.images++;

    for (const l of labels) {
      const text = (l.evidence ?? l.description ?? '').slice(0, 300);
      const verification = l.source === 'human' ? 'human-verified' : (l.verification ?? 'claim');
      coco.annotations.push({
        id: annId++,
        image_id: id,
        category_id: categoryId.get(l.category)!,
        bbox: l.bbox,
        area: l.bbox[2] * l.bbox[3],
        iscrowd: 0,
        dp_category: l.category,
        ccpa_type: CATEGORY_CROSSWALK[l.category]?.ccpa ?? null,
        mathur_category: CATEGORY_CROSSWALK[l.category]?.mathur ?? null,
        ui_element_type: uiElementType(l.category, text),
        text,
        lang: text ? detectLanguage(text) : lang,
        label_source: l.source,
        verification,
        ...(l.test ? { verification_test: l.test } : {}),
        ground_truth: l.source === 'human',
        ...(l.confidence !== undefined ? { confidence: Math.round(l.confidence * 1000) / 1000 } : {}),
        ...(l.severity ? { severity: l.severity } : {}),
        ...(l.description ? { description: l.description.slice(0, 500) } : {}),
        ...(l.location ? { location: l.location } : {}),
        ...(l.model ? { model: l.model } : {}),
      });
      stats.annotations++;
      ps.annotations++;
      inc(stats.perCategory, l.category);
      inc(stats.perSource, l.source);
      inc(stats.perVerification, verification);
    }
  });
  for (const d of Object.keys(perDomain)) {
    const ps = stats.perSplit[splits[d]];
    if (ps) ps.domains++;
  }

  // 4. Journeys: ordered steps and cross-step patterns linked to image ids.
  const journeys = new Map<string, { scriptId: string; stepCount: number; steps: Map<number, ReleaseImageInput[]> }>();
  for (const { input } of kept) {
    const j = input.journey;
    if (!j) continue;
    const entry = journeys.get(j.journeyId) ?? { scriptId: j.scriptId, stepCount: j.stepCount, steps: new Map() };
    entry.steps.set(j.stepIndex, [...(entry.steps.get(j.stepIndex) ?? []), input]);
    journeys.set(j.journeyId, entry);
  }
  for (const [journeyId, j] of journeys) {
    const stepImages = (stepIndex: number) =>
      (j.steps.get(stepIndex) ?? []).map((x) => imageIdOf.get(`${x.entryId}#${x.viewportIndex}`)).filter((n): n is number => n !== undefined);
    const steps = [...j.steps.keys()].sort((a, b) => a - b).map((stepIndex) => {
      const first = j.steps.get(stepIndex)![0];
      return {
        step_id: stepIndex,
        url: first.url,
        milestones: first.journey!.milestones,
        action: first.journey!.path[first.journey!.path.length - 1] ?? 'start',
        image_ids: stepImages(stepIndex),
        price_ledger_row: first.journey!.ledger ?? null,
      };
    });
    const findings = new Map<string, ReleaseJourneyInput['flowFindings'][number]>();
    for (const imgs of j.steps.values()) for (const f of imgs[0].journey!.flowFindings) findings.set(f.id, f);
    const crossStep = [...findings.values()].map((f) => {
      const category = normalise(f.category) ?? f.category;
      return {
        id: f.id,
        dp_category: category,
        ccpa_type: CATEGORY_CROSSWALK[category]?.ccpa ?? null,
        instrument: f.instrument,
        verification: f.strength,
        title: f.title,
        explanation: f.explanation ?? '',
        evidence: f.evidence.map((e) => ({ step_id: e.stepIndex, url: e.url, text: e.text, image_ids: stepImages(e.stepIndex) })),
      };
    });
    stats.journeys++;
    stats.crossStepPatterns += crossStep.length;
    files.push({
      path: `journeys/${journeyId.replace(/[^A-Za-z0-9_-]/g, '_')}.json`,
      data: JSON.stringify({ journey_id: journeyId, script_id: j.scriptId, step_count: j.stepCount, steps, cross_step_patterns: crossStep }, null, 2),
    });
  }

  files.push({ path: 'annotations/coco.json', data: JSON.stringify(coco) });
  files.push(...cocoToYolo(coco));
  files.push({ path: 'data.yaml', data: yoloDataYaml() });
  files.push({ path: 'splits.json', data: JSON.stringify(splits, null, 2) });
  files.push({ path: 'stats.json', data: JSON.stringify(stats, null, 2) });
  files.push({ path: 'README.md', data: datasheet(coco, stats, options) });
  return { files, coco, stats };
}
