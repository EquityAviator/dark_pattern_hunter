/**
 * Price history and the price watch (Phase 6B, J3).
 *
 * Every journey records the selling price and crossed-out "was" price of the
 * product pages it saw; the price watch re-visits chosen products in a
 * background tab (by hand, or daily with chrome.alarms). `judgeReferencePrice`
 * (@darkpatternhunter/agent) turns a product's history into a verdict.
 * Stored in chrome.storage.local.
 */
import {
	type JourneyRecord,
	type PriceObservation,
	extractReferencePrice,
	priceKey,
} from '@darkpatternhunter/agent';

import { snapshotOf, waitForTabComplete } from './tabs';

const KEY = 'dph-price-history';
/** Most observations kept per product (oldest dropped). */
const MAX_OBSERVATIONS = 120;
export const PRICE_WATCH_ALARM = 'dph-price-watch';

export interface PriceHistoryEntry {
  key: string;
  url: string;
  title: string;
  /** On the watch list (re-visited by the price watch). */
  watched: boolean;
  observations: PriceObservation[];
}

export type PriceHistory = Record<string, PriceHistoryEntry>;

export async function loadPriceHistory(): Promise<PriceHistory> {
  const got = await chrome.storage.local.get(KEY);
  return (got[KEY] as PriceHistory | undefined) ?? {};
}

async function save(h: PriceHistory): Promise<void> {
  await chrome.storage.local.set({ [KEY]: h });
}

/** Add one observation (at most one per product per hour). */
export async function recordPrice(url: string, title: string, obs: PriceObservation, watch = false): Promise<void> {
  const h = await loadPriceHistory();
  const key = priceKey(url);
  const e = h[key] ?? { key, url, title, watched: false, observations: [] };
  const last = e.observations[e.observations.length - 1];
  const sameHour = last && Date.parse(obs.at) - Date.parse(last.at) < 3_600_000 && last.price === obs.price && last.was === obs.was;
  if (!sameHour) e.observations = [...e.observations, obs].slice(-MAX_OBSERVATIONS);
  e.title = title || e.title;
  e.url = url;
  if (watch) e.watched = true;
  h[key] = e;
  await save(h);
}

export async function setWatched(key: string, watched: boolean): Promise<void> {
  const h = await loadPriceHistory();
  if (h[key]) {
    h[key].watched = watched;
    await save(h);
  }
}

export async function forgetProduct(key: string): Promise<void> {
  const h = await loadPriceHistory();
  delete h[key];
  await save(h);
}

/** Prices of the product pages a journey captured. */
export async function recordJourneyPrices(record: JourneyRecord): Promise<number> {
  let n = 0;
  for (const s of record.steps) {
    if (!s.evidence || !s.milestones.includes('product')) continue;
    const ref = extractReferencePrice(s.evidence);
    if (!ref) continue;
    await recordPrice(s.url, s.title, { at: s.at, price: ref.price, was: ref.was, currency: ref.currency, source: 'journey' });
    n++;
  }
  return n;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Visit a product in a background tab and record its prices. */
export async function checkPrice(url: string): Promise<{ ok: boolean; price?: number; was?: number; error?: string }> {
  let tabId: number | undefined;
  try {
    const tab = await chrome.tabs.create({ url, active: false });
    tabId = tab.id;
    if (tabId == null) throw new Error('could not open a tab');
    await waitForTabComplete(tabId, 30_000);
    await sleep(3000); // client-rendered prices
    const snap = await snapshotOf(tabId);
    if (!snap) throw new Error('could not read the page');
    const ref = extractReferencePrice(snap);
    if (!ref) throw new Error('no price found on the page');
    await recordPrice(url, snap.title, { at: new Date().toISOString(), price: ref.price, was: ref.was, currency: ref.currency, source: 'watch' }, true);
    return { ok: true, price: ref.price, was: ref.was };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    if (tabId != null) await chrome.tabs.remove(tabId).catch(() => undefined);
  }
}

/** Re-visit every watched product, one after another. */
export async function checkWatchedPrices(onEach?: (key: string, result: Awaited<ReturnType<typeof checkPrice>>) => void): Promise<void> {
  const h = await loadPriceHistory();
  for (const e of Object.values(h).filter((x) => x.watched)) {
    const r = await checkPrice(e.url);
    onEach?.(e.key, r);
  }
}

/** Daily automatic check (chrome.alarms); the service worker runs `checkWatchedPrices`. */
export async function setDailyWatch(on: boolean): Promise<void> {
  if (on) await chrome.alarms.create(PRICE_WATCH_ALARM, { periodInMinutes: 24 * 60, delayInMinutes: 1 });
  else await chrome.alarms.clear(PRICE_WATCH_ALARM);
}

export async function isDailyWatchOn(): Promise<boolean> {
  return !!(await chrome.alarms.get(PRICE_WATCH_ALARM));
}
