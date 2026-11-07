/**
 * @darkpatternhunter/dataset — keyboard review order (Phase 7).
 *
 * Labels are reviewed strongest evidence first: instrument and proven labels,
 * then located (grounded) ones, then claims; within a level, by confidence.
 * Decisions become verified labels: accepted ones are the ground truth,
 * rejected ones are kept as negatives (the release counts both).
 */

export interface ReviewableLabel {
  verification?: string;
  bboxSource?: string;
  confidence?: number;
}

/** 0 = strongest evidence. */
export function reviewRank(label: ReviewableLabel): number {
  const v = (label.verification ?? '').toLowerCase();
  if (v === 'instrument' || v === 'proven') return 0;
  if (v === 'grounded' || v === 'located' || label.bboxSource === 'dom')
    return 1;
  if (v === 'claim') return 2;
  return 3;
}

/** Indices of `labels` in review order (stable). */
export function reviewOrder(labels: readonly ReviewableLabel[]): number[] {
  return labels
    .map((l, i) => ({ i, r: reviewRank(l), c: l.confidence ?? 0 }))
    .sort((a, b) => a.r - b.r || b.c - a.c || a.i - b.i)
    .map((x) => x.i);
}

export type Decision = 'accepted' | 'rejected' | null;

/** Review progress over the decisions of a page. */
export function reviewProgress(decisions: readonly Decision[]): {
  accepted: number;
  rejected: number;
  open: number;
} {
  let accepted = 0;
  let rejected = 0;
  for (const d of decisions) {
    if (d === 'accepted') accepted++;
    else if (d === 'rejected') rejected++;
  }
  return { accepted, rejected, open: decisions.length - accepted - rejected };
}
