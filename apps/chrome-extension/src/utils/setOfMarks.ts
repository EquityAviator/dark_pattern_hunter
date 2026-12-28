/**
 * Set-of-Mark labelling for single-page analysis.
 *
 * Each viewport capture carries candidate elements measured from the DOM at
 * capture time (`observePage({ collectCandidates: true })`). This module draws
 * those candidates as numbered boxes on the screenshot and turns the request
 * into the `marks` variant: the model names which numbers are dark patterns
 * and quotes evidence, with thinking off; the boxes come from the DOM.
 * Without candidates the request is left as it was (whole-screenshot prompt).
 */
import type { MarkCandidate, ViewportCapture } from '@darkpatternhunter/domain';
import type { DetectionMark, DetectionRequest } from '@darkpatternhunter/inference';

const MARK_COLOR = '#e0201b';

/** Candidates → marks in screenshot pixels (ids from 1, top-to-bottom). */
export function candidatesToMarks(candidates: readonly MarkCandidate[], scale: number): DetectionMark[] {
  return candidates.map((c, i) => ({
    id: i + 1,
    box: [Math.round(c.x * scale), Math.round(c.y * scale), Math.round(c.width * scale), Math.round(c.height * scale)],
    kind: c.kind,
    text: c.text,
    states: c.states,
  }));
}

/** Draw numbered boxes on a screenshot; returns a JPEG data URL. */
export async function drawMarks(screenshot: string, marks: readonly DetectionMark[]): Promise<string> {
  const dataUrl = screenshot.startsWith('data:') ? screenshot : `data:image/png;base64,${screenshot}`;
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const g = canvas.getContext('2d')!;
  g.drawImage(bitmap, 0, 0);
  bitmap.close();
  const lw = Math.max(2, Math.round(bitmap.width / 640));
  const font = Math.max(12, Math.round(bitmap.width / 90));
  g.lineWidth = lw;
  g.font = `bold ${font}px sans-serif`;
  g.textBaseline = 'top';
  for (const m of marks) {
    const [x, y, w, h] = m.box;
    g.strokeStyle = MARK_COLOR;
    g.strokeRect(x, y, w, h);
    const label = String(m.id);
    const tw = g.measureText(label).width + font * 0.5;
    const th = font * 1.2;
    // Label above the box when there is room, else inside its top-left corner.
    const ly = y - th >= 0 ? y - th : y;
    g.fillStyle = MARK_COLOR;
    g.fillRect(x, ly, tw, th);
    g.fillStyle = '#fff';
    g.fillText(label, x + font * 0.25, ly + font * 0.1);
  }
  const out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
  const bytes = new Uint8Array(await out.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/jpeg;base64,${btoa(binary)}`;
}

/** Facts measured from the candidates, stated plainly for the model. */
export function witnessFactsFrom(marks: readonly DetectionMark[]): string[] {
  const facts: string[] = [];
  // States come from Page Agent's evidence snapshot (evidenceCandidates.ts).
  const with_ = (prefix: string) =>
    marks.filter((m) => m.states?.some((s) => s.startsWith(prefix))).map((m) => `#${m.id}`);
  const checked = marks.filter((m) => /checkbox|radio|toggle/.test(m.kind) && m.states?.includes('checked'));
  if (checked.length) facts.push(`Already ticked when the page loaded (user did not tick): ${checked.map((m) => `#${m.id}`).join(', ')}`);
  const struck = with_('strikethrough');
  if (struck.length) facts.push(`Struck-through text (reference / "was" price): ${struck.join(', ')}`);
  const timers = with_('countdown');
  if (timers.length) facts.push(`Countdown-style text: ${timers.join(', ')}`);
  const tiny = with_('tiny text');
  if (tiny.length) facts.push(`Text smaller than 11px: ${tiny.join(', ')}`);
  const faint = with_('low contrast');
  if (faint.length) facts.push(`Low-contrast text (below 3:1): ${faint.join(', ')}`);
  const ads = with_('ad / sponsored');
  if (ads.length) facts.push(`Marked as ad / sponsored: ${ads.join(', ')}`);
  const popups = with_('pop-up over');
  if (popups.length) facts.push(`Pop-up or dialog over the page (judge it by its text and close button; a pop-up alone is not a dark pattern): ${popups.join(', ')}`);
  const hardClose = marks.filter((m) => m.states?.some((s) => s.startsWith('close button only') || s === 'no visible close button'));
  if (hardClose.length) facts.push(`Pop-up with a tiny or missing close button: ${hardClose.map((m) => `#${m.id}`).join(', ')}`);
  return facts;
}

/**
 * `ScanCoordinator` hook: switch a viewport request to Set-of-Mark labelling
 * when its capture has DOM candidates. Never throws (falls back unchanged).
 */
export async function prepareMarksRequest(cap: ViewportCapture, request: DetectionRequest): Promise<DetectionRequest> {
  const candidates = cap.candidates ?? [];
  if (!candidates.length || !cap.viewport.width) return request;
  try {
    const scale = cap.size.width / cap.viewport.width;
    const marks = candidatesToMarks(candidates, scale);
    const screenshot = await drawMarks(cap.screenshot, marks);
    return {
      ...request,
      screenshot,
      promptVariant: 'marks',
      bboxSpace: 'pixelXYWH',
      marks,
      witnessFacts: [...witnessFactsFrom(marks), ...(request.witnessFacts ?? [])],
      thinking: 'off',
    };
  } catch {
    return request;
  }
}
