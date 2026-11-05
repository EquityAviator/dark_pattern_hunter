/**
 * Stored evaluation run scores (chrome.storage.local). Scores are small; the
 * full journey records live in the journey store, so every number can be
 * traced back to its journey.
 */
import type { RunScore } from '@darkpatternhunter/eval';

const KEY = 'dph-eval-runs';

export async function loadRunScores(): Promise<RunScore[]> {
  const got = await chrome.storage.local.get(KEY);
  return Array.isArray(got[KEY]) ? (got[KEY] as RunScore[]) : [];
}

export async function addRunScore(score: RunScore): Promise<RunScore[]> {
  const runs = [...(await loadRunScores()), score];
  await chrome.storage.local.set({ [KEY]: runs });
  return runs;
}

export async function clearRunScores(): Promise<void> {
  await chrome.storage.local.remove(KEY);
}
