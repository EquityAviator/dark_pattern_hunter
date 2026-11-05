/**
 * @darkpatternhunter/inference — detection that keeps reasoning on.
 *
 * Small local reasoning models (Qwen3 / Qwen3.5 on a 6K–8K context) can run
 * out of room while thinking about all 19 categories at once. Turning
 * thinking off avoids that but costs accuracy, so this cascade shrinks the
 * question instead:
 *
 *   1. full taxonomy, thinking on
 *   2. if the answer was all reasoning: three category batches (6–7 each),
 *      thinking on — each needs a fraction of the reasoning
 *   3. only a batch that still runs out is retried with thinking off
 *
 * Every category is asked about exactly once in the answer that counts, so
 * no category is dropped.
 */

import { TAXONOMY_ENTRIES, type TaxonomyEntry } from '@darkpatternhunter/domain';

import type { DetectionRequest } from './inference-request.js';
import type { ValidatedDetection } from './inference-response.js';
import type { DetectionInferenceService } from './inference-service.js';
import { ThinkingTruncatedError } from './parsing/response-parser.js';

/** Related categories together, so one batch's reasoning stays on one theme. */
export const CATEGORY_BATCHES: readonly (readonly string[])[] = [
  // Pressure and emotion
  ['Nagging', 'Scarcity & Popularity', 'FOMO / Urgency', 'Confirmshaming', 'Gamification Pressure', 'Hard To Close'],
  // Price and purchase
  ['Reference Pricing', 'Bundling', 'Sneaking', 'Hidden Information', 'Subscription Trap', 'Disguised Ads', 'Preselection'],
  // Interface and flow
  [
    'False Hierarchy',
    'Interface Interference',
    'Misdirection',
    'Obstruction',
    'Roach Motel',
    'Forced Action',
  ],
];

export interface CascadeResult {
  readonly detections: readonly ValidatedDetection[];
  /** `full`: answered in one call; `batched`: needed category batches. */
  readonly mode: 'full' | 'batched';
  /** Batches that were answered with thinking off (last resort). */
  readonly noThinkBatches: number;
  /** Batches that failed for another reason (their categories are missing). */
  readonly failedBatches: readonly string[];
  /** Token usage summed over the calls that answered (calls that failed report none). */
  readonly usage: { readonly calls: number; readonly promptTokens: number; readonly completionTokens: number };
}

function batchTaxonomy(
  labels: readonly string[],
  taxonomy: readonly TaxonomyEntry[],
): TaxonomyEntry[] {
  return taxonomy.filter((e) => labels.includes(e.label));
}

export async function detectKeepingThinking(
  service: DetectionInferenceService,
  request: DetectionRequest,
): Promise<CascadeResult> {
  const taxonomy = request.taxonomy.length ? request.taxonomy : TAXONOMY_ENTRIES;
  const usage = { calls: 0, promptTokens: 0, completionTokens: 0 };
  const count = (r: { usage?: { promptTokens: number; completionTokens: number } }) => {
    usage.calls++;
    usage.promptTokens += r.usage?.promptTokens ?? 0;
    usage.completionTokens += r.usage?.completionTokens ?? 0;
  };
  try {
    const full = await service.detect({ ...request, taxonomy, thinkingFallback: 'none' });
    count(full);
    return { detections: full.detections, mode: 'full', noThinkBatches: 0, failedBatches: [], usage };
  } catch (error) {
    usage.calls++;
    if (!(error instanceof ThinkingTruncatedError)) throw error;
  }

  const detections: ValidatedDetection[] = [];
  const failedBatches: string[] = [];
  let noThinkBatches = 0;
  // Categories not in any batch (custom taxonomies) form their own batch.
  const batched = new Set(CATEGORY_BATCHES.flat());
  const rest = taxonomy.filter((e) => !batched.has(e.label)).map((e) => e.label);
  const batches = [...CATEGORY_BATCHES, ...(rest.length ? [rest] : [])];

  for (const labels of batches) {
    const subset = batchTaxonomy(labels, taxonomy);
    if (!subset.length) continue;
    try {
      // eslint-disable-next-line no-await-in-loop -- one local model, one call at a time
      const r = await service.detect({ ...request, taxonomy: subset, thinkingFallback: 'none' });
      count(r);
      detections.push(...r.detections);
    } catch (error) {
      usage.calls++;
      if (!(error instanceof ThinkingTruncatedError)) {
        failedBatches.push(`${labels.join(', ')}: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
      try {
        // eslint-disable-next-line no-await-in-loop
        const r = await service.detect({ ...request, taxonomy: subset, thinkingFallback: 'no-think' });
        count(r);
        detections.push(...r.detections);
        noThinkBatches++;
      } catch (inner) {
        failedBatches.push(`${labels.join(', ')}: ${inner instanceof Error ? inner.message : String(inner)}`);
      }
    }
  }
  if (!detections.length && failedBatches.length === batches.length) {
    throw new Error(`Every category batch failed — ${failedBatches[0]}`);
  }
  return { detections, mode: 'batched', noThinkBatches, failedBatches, usage };
}
