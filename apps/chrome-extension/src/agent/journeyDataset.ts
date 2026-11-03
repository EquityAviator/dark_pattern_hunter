/**
 * Journey → Dataset Collection.
 *
 * Converts a finished journey into dataset entries (one per captured page,
 * see `journeyToDatasetEntries`) and stores them with the regular dataset
 * store, so they show up in Dataset Collection, the label review UI and
 * every exporter. Adding the same journey twice overwrites its entries
 * (entry ids are derived from the journey id).
 */
import { type JourneyRecord, journeyToDatasetEntries } from '@darkpatternhunter/agent';

import { type DatasetEntry, storeDatasetEntry } from '../utils/datasetDB';
import { getSiteName } from '../utils/pakistaniSites';
import { markAddedToDataset } from './journeyStore';

export async function addJourneyToDataset(record: JourneyRecord): Promise<string[]> {
  const entries = journeyToDatasetEntries(record, {
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
    siteName: getSiteName,
  });
  for (const entry of entries) {
    // Structurally the dataset entry type (+ `journey`); see packages/agent/src/journey/dataset.ts.
    await storeDatasetEntry(entry as unknown as DatasetEntry);
  }
  const ids = entries.map((e) => e.id);
  await markAddedToDataset(record.id, ids);
  return ids;
}
