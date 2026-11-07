/**
 * Collection queue (Phase 7): every URL to collect — single-page analysis or
 * a journey — in one queue stored in IndexedDB, worked through by one runner
 * in one work tab. Closing the side panel or restarting the browser only
 * pauses it: items left running go back to waiting and Resume continues.
 * Scheduling rules (per-site gap, one retry after a back-off) come from
 * @darkpatternhunter/dataset.
 */
import { getJourneyScript } from '@darkpatternhunter/agent';
import {
  DEFAULT_QUEUE_POLICY,
  type QueueItem,
  type QueueMode,
  afterFailure,
  afterSuccess,
  pickNext,
  planEnqueue,
  recoverInterrupted,
} from '@darkpatternhunter/dataset';
import { IndexedDBManager } from '@darkpatternhunter/persistence';

import { JourneyRunner } from '../agent/JourneyRunner';
import { waitForTabComplete } from '../agent/tabs';
import { saveCollectedEntry } from './datasetDedupe';
import { analyzeTabToEntry } from './pageAnalysis';

const STORE = 'queue';
const db = new IndexedDBManager('dph_collection', 1, [
  { name: STORE, keyPath: 'id' },
]);

export async function listQueue(): Promise<QueueItem[]> {
  return (await db.getAll<QueueItem>(STORE, false)).sort(
    (a, b) => a.addedAt - b.addedAt,
  );
}

async function put(item: QueueItem): Promise<void> {
  await db.put(STORE, item);
}

/** Add URLs; a page already queued (or done) in the same mode is skipped. */
export async function enqueue(
  urls: readonly string[],
  mode: QueueMode,
  scriptId?: string,
): Promise<{ added: number; duplicates: number }> {
  const { add, duplicates } = planEnqueue(await listQueue(), urls, mode, {
    scriptId,
  });
  for (const item of add) await put(item);
  collectionRunner.notify();
  return { added: add.length, duplicates };
}

/** Failed items go back to waiting (attempts reset). */
export async function retryFailed(): Promise<number> {
  const failed = (await listQueue()).filter((i) => i.state === 'failed');
  for (const i of failed)
    await put({
      ...i,
      state: 'waiting',
      attempts: 0,
      notBefore: undefined,
      error: undefined,
      updatedAt: Date.now(),
    });
  collectionRunner.notify();
  return failed.length;
}

/** Remove finished items (done / skipped), or everything not running. */
export async function clearQueue(which: 'finished' | 'all'): Promise<void> {
  for (const i of await listQueue()) {
    if (i.state === 'running') continue;
    if (which === 'all' || i.state === 'done' || i.state === 'skipped')
      await db.delete(STORE, i.id);
  }
  collectionRunner.notify();
}

export async function skipItem(id: string): Promise<void> {
  const item = (await listQueue()).find((i) => i.id === id);
  if (item && item.state !== 'running')
    await put({ ...item, state: 'skipped', updatedAt: Date.now() });
  collectionRunner.notify();
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface RunnerStatus {
  running: boolean;
  current?: QueueItem;
  message?: string;
  /** Waiting for a site's cool-down / a retry back-off (ms). */
  waitingMs?: number;
}

/** Works through the queue, one item at a time, in one work tab. */
class CollectionRunner extends EventTarget {
  status: RunnerStatus = { running: false };
  private stopRequested = false;
  private tabId: number | null = null;
  private lastVisit: Record<string, number> = {};
  readonly journeys = new JourneyRunner();

  notify(): void {
    this.dispatchEvent(new Event('change'));
  }

  private set(patch: Partial<RunnerStatus>): void {
    this.status = { ...this.status, ...patch };
    this.notify();
  }

  async start(): Promise<void> {
    if (this.status.running) return;
    this.stopRequested = false;
    this.set({
      running: true,
      message: 'Starting…',
      current: undefined,
      waitingMs: undefined,
    });
    try {
      for (const i of recoverInterrupted(await listQueue())) await put(i);
      while (!this.stopRequested) {
        const items = await listQueue();
        const { item, waitMs } = pickNext(
          items,
          this.lastVisit,
          Date.now(),
          DEFAULT_QUEUE_POLICY,
        );
        if (!item) {
          if (waitMs === undefined) break; // nothing left
          this.set({
            current: undefined,
            waitingMs: waitMs,
            message: `Waiting ${Math.ceil(waitMs / 1000)} s (per-site pacing / retry)`,
          });
          await sleep(Math.min(waitMs, 3000));
          continue;
        }
        const running: QueueItem = {
          ...item,
          state: 'running',
          updatedAt: Date.now(),
        };
        await put(running);
        this.set({
          current: running,
          waitingMs: undefined,
          message: `Opening ${item.url}`,
        });
        try {
          const entryIds = await this.runItem(running);
          await put(afterSuccess(running, entryIds));
        } catch (error) {
          // A pause is not a failure: the item simply waits for Resume.
          await put(
            this.stopRequested
              ? { ...running, state: 'waiting', updatedAt: Date.now() }
              : afterFailure(
                  running,
                  error instanceof Error ? error.message : String(error),
                ),
          );
        }
        this.lastVisit[item.domain] = Date.now();
        this.notify();
      }
    } finally {
      this.set({
        running: false,
        current: undefined,
        waitingMs: undefined,
        message: this.stopRequested ? 'Paused' : 'Queue finished',
      });
    }
  }

  /** Pause: the item in progress is stopped and goes back to waiting. */
  async stop(): Promise<void> {
    this.stopRequested = true;
    if (this.status.current?.mode === 'journey') await this.journeys.stop();
    this.set({ message: 'Pausing…' });
  }

  private async workTab(url: string): Promise<number> {
    if (this.tabId !== null) {
      const alive = await chrome.tabs.get(this.tabId).catch(() => null);
      if (alive) {
        await chrome.tabs.update(this.tabId, { url, active: true });
        return this.tabId;
      }
    }
    const tab = await chrome.tabs.create({ url, active: true });
    if (tab.id == null) throw new Error('Could not open a work tab');
    if (tab.windowId != null)
      await chrome.windows
        .update(tab.windowId, { focused: true })
        .catch(() => undefined);
    this.tabId = tab.id;
    return tab.id;
  }

  private async runItem(item: QueueItem): Promise<string[]> {
    const tabId = await this.workTab(item.url);
    await waitForTabComplete(tabId, 30_000).catch(() => undefined);
    await sleep(2500);
    if (this.stopRequested) throw new Error('paused');

    if (item.mode === 'analyze') {
      const { entry } = await analyzeTabToEntry(tabId, (message) =>
        this.set({ message }),
      );
      const stored = await saveCollectedEntry(entry);
      return [stored.id];
    }

    const script = getJourneyScript(item.scriptId ?? '');
    if (!script) throw new Error(`Unknown journey script ${item.scriptId}`);
    const loaded = await chrome.tabs.get(tabId);
    this.set({
      message: `Journey ${script.title.split(' (')[0]} on ${item.domain}`,
    });
    const record = await this.journeys.start(
      script,
      { tabId, url: loaded.url || item.url },
      { vision: true, addToDataset: true },
    );
    if (record.status === 'error')
      throw new Error(record.outcome?.split('\n')[0] || 'journey failed');
    return this.journeys.saved?.summary?.datasetEntryIds ?? [];
  }
}

/** One runner for the whole extension page. */
export const collectionRunner = new CollectionRunner();
