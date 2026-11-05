/**
 * Running journeys on the evaluation lab (Phase 5).
 *
 * For each scenario × language × repeat: reset the scenario's server state,
 * open its shop in the work tab, run the scenario's journey script in
 * evaluation mode (screenshot-only baseline on the same captures), then fetch
 * the ground truth and the server's event log and score the run.
 */
import { getJourneyScript } from '@darkpatternhunter/agent';
import { type LabEvent, type LabLang, type RunScore, type ScenarioInfo, scoreRun } from '@darkpatternhunter/eval';
import type { JourneyRunner } from '../../agent/JourneyRunner';
import { waitForTabComplete } from '../../agent/journeyPostProcess';

export const DEFAULT_LAB_URL = 'http://localhost:4600';

export interface LabPlanItem {
  scenario: string;
  lang: LabLang;
  seed: number;
}

/** Scenario list from the lab index (`/__truth/all`, seed 0). */
export async function fetchLabScenarios(labUrl: string): Promise<ScenarioInfo[]> {
  const res = await fetch(`${labUrl.replace(/\/$/, '')}/__truth/all`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`The lab answered HTTP ${res.status}.`);
  return (await res.json()) as ScenarioInfo[];
}

export function scenarioBase(labUrl: string, item: LabPlanItem): string {
  const u = new URL(labUrl);
  const host = `${item.scenario}--${item.lang}${item.seed ? `--s${item.seed}` : ''}.lab.localhost`;
  return `${u.protocol}//${host}${u.port ? `:${u.port}` : ''}`;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function runLabItem(
  runner: JourneyRunner,
  tabId: number,
  labUrl: string,
  item: LabPlanItem,
  options: { baseline: boolean },
): Promise<RunScore> {
  const base = scenarioBase(labUrl, item);
  const info = (await (await fetch(`${base}/__truth`, { cache: 'no-store' })).json()) as ScenarioInfo;
  const script = getJourneyScript(info.script);
  if (!script) throw new Error(`Unknown journey script ${info.script}.`);
  // Forget the scenario's sessions and events: an old session cookie then maps to
  // nothing and the visitor starts with an empty cart.
  await fetch(`${base}/__lab/reset`, { method: 'POST' });
  const startUrl = base + info.startPath;
  await chrome.tabs.update(tabId, { url: startUrl, active: true });
  await waitForTabComplete(tabId, 20_000).catch(() => undefined);
  await sleep(1200);
  const record = await runner.start(script, { tabId, url: startUrl }, {
    vision: true,
    addToDataset: false,
    evaluation: { baseline: options.baseline, scenario: `${item.scenario}--${item.lang}--s${item.seed}` },
  });
  const events = (await (await fetch(`${base}/__lab/events`, { cache: 'no-store' })).json()) as LabEvent[];
  return scoreRun(info, record, events);
}
