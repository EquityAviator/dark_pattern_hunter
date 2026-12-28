/**
 * Set-of-Mark candidates from Page Agent's evidence snapshot.
 *
 * The page controller (Page Agent, Journey mode) already measures what the
 * marks need: indexed interactive elements with viewport boxes, every
 * checkbox / radio / select with its state and label, pop-ups with their
 * coverage and close buttons, and text blocks with font size, WCAG contrast,
 * strikethrough and "sponsored" links. This turns one snapshot (taken right
 * after a capture, same layout) into the candidates drawn on the screenshot.
 */
import type { MarkCandidate } from '@darkpatternhunter/domain';
import type { EvidenceRect, EvidenceSnapshot } from '@darkpatternhunter/page-controller';

export const MAX_CANDIDATES = 40;

const PRESSURE =
  /(only\s*\d+\s*(left|remaining)|left in stock|selling fast|\d+\s*(sold|people|bought|viewing|watching)|hurry|limited|ends? (in|soon|today)|last chance|flash sale|offer ends|don'?t miss|no,? thanks|i don'?t want|fee|charges?|subscription|auto.?renew|free trial|سیل|صرف|جلدی|محدود|آفر|ختم|baqi|sirf|jaldi|khatam)/i;
const TIMER = /\b\d{1,2}\s*[:]\s*\d{2}(\s*:\s*\d{2})?\b|\b\d+\s*(d|h|hrs?)\b\s*:?\s*\d+\s*(m|min)\b/i;
const PRICE = /(rs\.?|pkr|₨|\$|€|£)\s*[\d,]+|[\d,]+\s*(rs|pkr)\b|\d+\s*%\s*off/i;

interface Scored extends MarkCandidate {
  readonly score: number;
}

/** Page rect → viewport rect, or null when it is not on screen. */
function inViewport(r: EvidenceRect, scrollY: number, vw: number, vh: number, page: boolean): EvidenceRect | null {
  const y = page ? r.y - scrollY : r.y;
  if (r.width < 6 || r.height < 6) return null;
  if (y + r.height <= 0 || r.x + r.width <= 0 || y >= vh || r.x >= vw) return null;
  const x0 = Math.max(0, r.x);
  const y0 = Math.max(0, y);
  return { x: x0, y: y0, width: Math.min(r.x + r.width, vw) - x0, height: Math.min(y + r.height, vh) - y0 };
}

export function snapshotToCandidates(snap: EvidenceSnapshot, max = MAX_CANDIDATES): MarkCandidate[] {
  const { width: vw, height: vh, scrollY } = snap.viewport;
  const out: Scored[] = [];
  const push = (r: EvidenceRect | null, kind: string, text: string, states: string[], score: number) => {
    if (!r) return;
    out.push({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height), kind, text: text.slice(0, 140), states, score });
  };

  // Checkboxes, radios, toggles, selects with their state.
  for (const c of snap.formControls) {
    if (!c.visible) continue;
    const kind = c.type === 'select' ? 'select' : c.type === 'switch' ? 'toggle' : c.type === 'radio' ? 'radio' : 'checkbox';
    const states =
      kind === 'select' ? [`selected: ${c.selectedText ?? ''}`] : [c.checked ? 'checked' : 'unchecked'];
    if (c.disabled) states.push('disabled');
    // Native inputs are often visually hidden behind a custom box: widen tiny ones to their label row.
    const r = inViewport(c.pageRect, scrollY, vw, vh, true);
    push(r, kind, c.type === 'select' ? c.selectedText ?? c.label : c.label, states, 100);
  }

  // Pop-ups: dialogs, or fixed layers that cover a real share of the screen.
  for (const o of snap.overlays) {
    if (o.kind !== 'dialog' && o.viewportCoverage < 0.2) continue;
    const states = [`pop-up over ${Math.round(o.viewportCoverage * 100)}% of the screen`];
    const smallest = o.closeControls.reduce<number | null>((m, c) => (m === null ? Math.min(c.width, c.height) : Math.min(m, c.width, c.height)), null);
    if (!o.closeControls.length) states.push('no visible close button');
    else if (smallest !== null && smallest < 20) states.push(`close button only ${smallest}px`);
    push(inViewport(o.rect, scrollY, vw, vh, false), 'popup', o.text, states, 90);
  }

  // Text blocks: prices, struck "was" prices, timers, pressure copy, tiny or faint text, ad marks.
  for (const t of snap.textBlocks ?? []) {
    const text = t.text;
    if (text.length < 2 || text.length > 160) continue;
    const states: string[] = [];
    if (t.strike) states.push('strikethrough');
    if (t.fontPx !== undefined && t.fontPx < 11) states.push(`tiny text ${t.fontPx}px`);
    if (t.contrast !== undefined && t.contrast < 3) states.push(`low contrast ${t.contrast.toFixed(1)}:1`);
    if (t.adFor) states.push('ad / sponsored mark');
    let kind = '';
    let score = 0;
    if (TIMER.test(text)) {
      kind = 'timer';
      states.push('countdown');
      score = 95;
    } else if (PRICE.test(text)) {
      kind = 'price';
      score = t.strike ? 90 : 55;
    } else if (PRESSURE.test(text)) {
      kind = 'text';
      score = 85;
    } else if (states.length) {
      kind = 'text';
      score = 45;
    }
    if (!kind) continue;
    push(inViewport(t.pageRect, scrollY, vw, vh, true), kind, text, states, score);
  }

  // Interactive elements (buttons, links, inputs) by the agent's own index.
  for (const e of snap.elements) {
    const tag = e.tagName;
    const role = e.attributes.role ?? '';
    if (/^(input)$/.test(tag) && /checkbox|radio/.test(e.attributes.type ?? '')) continue; // covered above
    const kind = tag === 'a' && role !== 'button' ? 'link' : tag === 'select' ? 'select' : tag === 'input' ? 'input' : 'button';
    const text = e.text || e.attributes['aria-label'] || e.attributes.title || '';
    if (!text && kind !== 'input') continue;
    const states: string[] = [];
    if (e.attributes.disabled !== undefined) states.push('disabled');
    const score = PRESSURE.test(text) || PRICE.test(text) ? 80 : kind === 'button' ? 50 : 20;
    push(inViewport(e.rect, scrollY, vw, vh, false), kind, text, states, score);
  }

  // Keep the most informative, drop near-identical boxes, order top-to-bottom.
  const kept: Scored[] = [];
  for (const c of out.sort((a, b) => b.score - a.score)) {
    const dup = kept.some(
      (k) => Math.abs(k.x - c.x) < 6 && Math.abs(k.y - c.y) < 6 && Math.abs(k.width - c.width) < 10 && Math.abs(k.height - c.height) < 10,
    );
    if (!dup) kept.push(c);
    if (kept.length >= max) break;
  }
  return kept.sort((a, b) => a.y - b.y || a.x - b.x).map(({ score: _s, ...c }) => c);
}

/** Ask the tab's page controller for an evidence snapshot (null when not reachable). */
async function requestSnapshot(tabId: number): Promise<EvidenceSnapshot | null> {
  try {
    const res = await chrome.runtime.sendMessage({ type: 'PAGE_CONTROL', action: 'get_evidence_snapshot', targetTabId: tabId, payload: [] });
    return res && typeof res === 'object' && 'elements' in res ? (res as EvidenceSnapshot) : null;
  } catch {
    return null;
  }
}

/** `observePage({ candidateSource })` source backed by Page Agent's evidence snapshot. */
export async function evidenceCandidateSource(tabId: number): Promise<readonly MarkCandidate[]> {
  const snap = await requestSnapshot(tabId);
  return snap ? snapshotToCandidates(snap) : [];
}
