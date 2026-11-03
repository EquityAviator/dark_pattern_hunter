/**
 * Journey store — saved journeys in IndexedDB.
 *
 * Two stores in one database:
 *   - `journey_index`: a small summary per journey for the history list
 *     (loads instantly, no screenshots);
 *   - `journeys`: the full record (steps, evidence, base64 screenshots).
 * The oldest journeys are pruned past `MAX_JOURNEYS` (a journey with
 * all-viewport captures can be several MB).
 */
import type { JourneyRecord } from '@darkpatternhunter/agent';
import { IndexedDBManager } from '@darkpatternhunter/persistence';

const DB_NAME = 'dph_journeys';
const DB_VERSION = 1;
const INDEX_STORE = 'journey_index';
const RECORD_STORE = 'journeys';
export const MAX_JOURNEYS = 60;

export interface JourneySummary {
  id: string;
  /** Sort key used by the store's `timestamp` index. */
  timestamp: number;
  scriptId: string;
  host: string;
  startUrl: string;
  status: JourneyRecord['status'];
  steps: number;
  captures: number;
  findings: number;
  visionDetections: number;
  categories: string[];
  modelName?: string;
  /** Dataset entry ids created from this journey (empty: not added yet). */
  datasetEntryIds: string[];
}

interface StoredJourney {
  id: string;
  timestamp: number;
  record: JourneyRecord;
}

const db = new IndexedDBManager(DB_NAME, DB_VERSION, [
  { name: INDEX_STORE, keyPath: 'id' },
  { name: RECORD_STORE, keyPath: 'id' },
]);

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function summarize(record: JourneyRecord, datasetEntryIds: string[] = []): JourneySummary {
  const findings = record.analysis?.findings ?? [];
  const vision = record.vision?.detections ?? [];
  return {
    id: record.id,
    timestamp: Date.parse(record.startedAt) || Date.now(),
    scriptId: record.scriptId,
    host: hostOf(record.startUrl),
    startUrl: record.startUrl,
    status: record.status,
    steps: record.steps.length,
    captures: record.steps.reduce((n, s) => n + s.screenshots.length, 0),
    findings: findings.length,
    visionDetections: vision.length,
    categories: [...new Set([...findings.map((f) => f.category), ...vision.map((d) => d.category)])],
    modelName: record.modelName,
    datasetEntryIds,
  };
}

/** Save (or overwrite) a finished journey, keeping its dataset link. */
export async function saveJourney(record: JourneyRecord): Promise<JourneySummary> {
  const existing = await db.get<JourneySummary>(INDEX_STORE, record.id);
  const summary = summarize(record, existing?.datasetEntryIds ?? []);
  await db.put<StoredJourney>(RECORD_STORE, { id: record.id, timestamp: summary.timestamp, record });
  await db.put(INDEX_STORE, summary);
  await prune();
  return summary;
}

/** Newest first. */
export async function listJourneys(): Promise<JourneySummary[]> {
  const all = await db.getAll<JourneySummary>(INDEX_STORE);
  return all.sort((a, b) => b.timestamp - a.timestamp);
}

export async function loadJourney(id: string): Promise<JourneyRecord | undefined> {
  return (await db.get<StoredJourney>(RECORD_STORE, id))?.record;
}

export async function deleteJourney(id: string): Promise<void> {
  await db.delete(RECORD_STORE, id);
  await db.delete(INDEX_STORE, id);
}

export async function markAddedToDataset(id: string, entryIds: string[]): Promise<void> {
  const summary = await db.get<JourneySummary>(INDEX_STORE, id);
  if (summary) await db.put(INDEX_STORE, { ...summary, datasetEntryIds: entryIds });
}

async function prune(): Promise<void> {
  const all = await listJourneys();
  for (const old of all.slice(MAX_JOURNEYS)) await deleteJourney(old.id);
}
