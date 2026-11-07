/**
 * Duplicate handling for Dataset Collection (Phase 7).
 *
 * Saving a collected page:
 *   - a page already collected and not yet reviewed is replaced by the new
 *     analysis (same entry id; the earlier visit is kept in its history);
 *   - a page already reviewed is never overwritten — your boxes belong to its
 *     screenshots — the visit is only noted in its history;
 *   - journey pages are always stored as they are (each has its place in a flow).
 * The clean-up finds duplicates already in the dataset (same page, or a
 * near-identical screenshot on the same site); nothing is removed until you
 * confirm.
 */
import {
  type DuplicateGroup,
  canonicalPageKey,
  differenceHash,
  findDuplicateGroups,
} from '@darkpatternhunter/dataset';

import {
  type DatasetEntry,
  deleteDatasetEntry,
  getDatasetEntries,
  storeDatasetEntry,
} from './datasetDB';

const isReviewed = (e: DatasetEntry) =>
  e.status === 'verified' || (e.verified_labels?.length ?? 0) > 0;

/** 64-bit difference hash of a screenshot (9×8 grey thumbnail). */
export async function fingerprintOf(
  dataUrl: string | undefined,
): Promise<string | undefined> {
  if (!dataUrl || typeof OffscreenCanvas === 'undefined') return undefined;
  try {
    const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
    const canvas = new OffscreenCanvas(9, 8);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0, 9, 8);
    bitmap.close();
    const { data } = ctx.getImageData(0, 0, 9, 8);
    const grey: number[] = [];
    for (let i = 0; i < data.length; i += 4)
      grey.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    return differenceHash(grey);
  } catch {
    return undefined;
  }
}

const firstShot = (e: DatasetEntry) =>
  e.viewport_screenshots?.[0]?.screenshot ?? e.screenshot;

/** Store a freshly collected page, following the duplicate rules above. Returns the entry that is now stored. */
export async function saveCollectedEntry(
  entry: DatasetEntry,
): Promise<DatasetEntry> {
  const pageKey = canonicalPageKey(entry.url);
  const fingerprint = await fingerprintOf(firstShot(entry));
  const fresh: DatasetEntry = {
    ...entry,
    collection: { ...entry.collection, pageKey, fingerprint },
  };
  if (entry.journey) {
    await storeDatasetEntry(fresh);
    return fresh;
  }
  const existing = (await getDatasetEntries()).find(
    (e) =>
      !e.journey &&
      e.id !== entry.id &&
      (e.collection?.pageKey ?? canonicalPageKey(e.url)) === pageKey,
  );
  if (!existing) {
    await storeDatasetEntry(fresh);
    return fresh;
  }
  const visit = {
    timestamp: existing.timestamp,
    autoLabels: existing.auto_labels?.length ?? 0,
    model: existing.metadata?.researchContext?.modelUsed,
  };
  if (isReviewed(existing)) {
    const kept: DatasetEntry = {
      ...existing,
      collection: {
        ...existing.collection,
        pageKey,
        history: [
          ...(existing.collection?.history ?? []),
          {
            timestamp: entry.timestamp,
            autoLabels: entry.auto_labels?.length ?? 0,
            model: entry.metadata?.researchContext?.modelUsed,
            outcome: 'kept-reviewed',
          },
        ],
      },
    };
    await storeDatasetEntry(kept);
    return kept;
  }
  const replaced: DatasetEntry = {
    ...fresh,
    id: existing.id,
    collection: {
      ...fresh.collection,
      history: [
        ...(existing.collection?.history ?? []),
        { ...visit, outcome: 'replaced' },
      ],
    },
  };
  await storeDatasetEntry(replaced);
  return replaced;
}

/** Duplicate groups among stored entries (fingerprints computed and saved where missing). */
export async function findDuplicates(
  onProgress?: (done: number, total: number) => void,
): Promise<{ groups: DuplicateGroup[]; entries: DatasetEntry[] }> {
  const entries = await getDatasetEntries();
  let done = 0;
  for (const e of entries) {
    if (!e.journey && !e.collection?.fingerprint) {
      const fingerprint = await fingerprintOf(firstShot(e));
      if (fingerprint) {
        e.collection = {
          ...e.collection,
          pageKey: e.collection?.pageKey ?? canonicalPageKey(e.url),
          fingerprint,
        };
        await storeDatasetEntry(e);
      }
    }
    onProgress?.(++done, entries.length);
  }
  const groups = findDuplicateGroups(
    entries.map((e) => ({
      id: e.id,
      url: e.url,
      timestamp: e.timestamp,
      reviewed: isReviewed(e),
      fingerprint: e.collection?.fingerprint,
      journey: !!e.journey,
    })),
  );
  return { groups, entries };
}

/** Remove the duplicates of each group (the kept entry stays). */
export async function removeDuplicates(
  groups: readonly DuplicateGroup[],
): Promise<number> {
  let n = 0;
  for (const g of groups) {
    for (const id of g.remove) {
      await deleteDatasetEntry(id);
      n++;
    }
  }
  return n;
}
