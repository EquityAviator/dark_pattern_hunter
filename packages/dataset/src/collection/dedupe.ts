/**
 * @darkpatternhunter/dataset — duplicate pages in a collection (Phase 7).
 *
 * Two entries are the same page when their canonical page keys match, or when
 * their first screenshots are near-identical (64-bit difference hash within a
 * small Hamming distance) on the same site. Journey entries are left alone:
 * each carries its own place in a flow.
 */
import { canonicalPageKey, domainOfUrl } from './queue.js';

export interface DedupeCandidate {
  id: string;
  url: string;
  timestamp: number;
  /** Reviewed by a person (verified labels or status `verified`). */
  reviewed: boolean;
  /** 16 hex digits: 64-bit difference hash of the first screenshot. */
  fingerprint?: string;
  /** Part of a journey (never merged). */
  journey?: boolean;
}

export interface DuplicateGroup {
  /** Why they are duplicates. */
  reason: 'same-page' | 'same-screenshot';
  /** The entry to keep: the reviewed one, else the newest. */
  keep: string;
  /** Entries that would be removed. */
  remove: string[];
}

/** Hamming distance between two 64-bit hex hashes. */
export function hammingHex(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i += 4) {
    let x =
      (Number.parseInt(a.slice(i, i + 4) || '0', 16) ^
        Number.parseInt(b.slice(i, i + 4) || '0', 16)) >>>
      0;
    while (x) {
      d += x & 1;
      x >>>= 1;
    }
  }
  return d;
}

/**
 * 64-bit difference hash of an image given as 9×8 grey levels (row-major):
 * each bit says whether a pixel is brighter than its right neighbour.
 */
export function differenceHash(grey9x8: ArrayLike<number>): string {
  let hex = '';
  let nibble = 0;
  let bits = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      nibble =
        (nibble << 1) | (grey9x8[y * 9 + x] > grey9x8[y * 9 + x + 1] ? 1 : 0);
      if (++bits === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bits = 0;
      }
    }
  }
  return hex;
}

function pick(group: DedupeCandidate[]): { keep: string; remove: string[] } {
  const keep = [...group].sort(
    (a, b) =>
      Number(b.reviewed) - Number(a.reviewed) || b.timestamp - a.timestamp,
  )[0];
  return {
    keep: keep.id,
    remove: group.filter((g) => g.id !== keep.id).map((g) => g.id),
  };
}

/** Groups of duplicate entries (each entry in at most one group). */
export function findDuplicateGroups(
  entries: readonly DedupeCandidate[],
  maxHamming = 4,
): DuplicateGroup[] {
  const pages = entries.filter((e) => !e.journey);
  const used = new Set<string>();
  const groups: DuplicateGroup[] = [];

  const byKey = new Map<string, DedupeCandidate[]>();
  for (const e of pages)
    byKey.set(canonicalPageKey(e.url), [
      ...(byKey.get(canonicalPageKey(e.url)) ?? []),
      e,
    ]);
  for (const g of byKey.values()) {
    if (g.length < 2) continue;
    groups.push({ reason: 'same-page', ...pick(g) });
    for (const e of g) used.add(e.id);
  }

  const rest = pages.filter((e) => !used.has(e.id) && e.fingerprint);
  for (let i = 0; i < rest.length; i++) {
    if (used.has(rest[i].id)) continue;
    const g = [rest[i]];
    for (let j = i + 1; j < rest.length; j++) {
      if (used.has(rest[j].id)) continue;
      if (
        domainOfUrl(rest[j].url) === domainOfUrl(rest[i].url) &&
        hammingHex(rest[i].fingerprint!, rest[j].fingerprint!) <= maxHamming
      )
        g.push(rest[j]);
    }
    if (g.length < 2) continue;
    groups.push({ reason: 'same-screenshot', ...pick(g) });
    for (const e of g) used.add(e.id);
  }
  return groups;
}
