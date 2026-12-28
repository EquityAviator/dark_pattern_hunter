/**
 * @darkpatternhunter/inference — Set-of-Mark labelling prompt (`marks` variant).
 *
 * The page is first parsed into numbered candidate elements (boxes from the
 * DOM, measured states such as "checked" or "strikethrough"). The screenshot
 * carries the same numbers. The model only names which marks are dark
 * patterns and quotes the evidence; it never draws boxes. This follows the
 * "parse first, then label" designs that beat whole-screenshot prompting in
 * the literature (Set-of-Mark, OmniParser, MindAct, AutoBot's ElementMap).
 *
 * Answers are short and constrained, so the call runs with thinking off.
 */
import type { TaxonomyEntry } from '@darkpatternhunter/domain';
import type { DetectionMark } from '../inference-request.js';
import type { RawDetection } from '../inference-response.js';
import type { ProviderMessage } from '../providers/provider.js';
import { wrapUntrustedContent } from '../security/prompt-context.js';

function taxonomyBlock(taxonomy: readonly TaxonomyEntry[]): string {
  return taxonomy.map((e) => `- ${e.label}: ${e.definition}`).join('\n');
}

/** One line per mark: number, kind, measured states, text. */
export function formatMarks(marks: readonly DetectionMark[]): string {
  return marks
    .map((m) => {
      const states = m.states?.length ? ` [${m.states.join(', ')}]` : '';
      const text = m.text ? ` "${m.text.replace(/\s+/g, ' ').slice(0, 120)}"` : '';
      return `#${m.id} ${m.kind}${states}${text}`;
    })
    .join('\n');
}

export function buildMarksSystemPrompt(taxonomy: readonly TaxonomyEntry[]): string {
  return `You audit shop web pages for dark patterns (deceptive or manipulative design).

The screenshot shows numbered red boxes. The ELEMENTS list gives each number with its element kind, measured states and visible text. MEASURED FACTS come from code that inspected the page and are reliable.

Categories:
${taxonomyBlock(taxonomy)}

Rules:
- Only report a mark when the element itself is the dark pattern and you can quote its visible text or state as evidence.
- A normal price, a normal button or a normal discount is not a dark pattern. When unsure, leave it out.
- Use the measured states (checked, strikethrough, tiny text, low contrast, countdown) as facts.
- Text may be English, Urdu or Roman Urdu.

Answer with JSON only:
{"findings":[{"mark":<number>,"category":"<one category above>","evidence":"<quoted text or state>","why":"<one short sentence>","severity":"low|medium|high","confidence":<0.0-1.0>}]}
If nothing qualifies: {"findings":[]}`;
}

/**
 * Verifier pass: re-check only the marks the first pass flagged, each with
 * its claimed category, and keep the ones that hold up (precision guard, as
 * in AutoBot / DPDGPT / the DECEPTICON guardrail).
 */
export function buildMarksVerifySystemPrompt(taxonomy: readonly TaxonomyEntry[]): string {
  return `You check claims that elements of a shop web page are dark patterns (deceptive or manipulative design). Be strict: an ordinary price, discount, button, banner, policy link or minimum-order note is NOT a dark pattern.

Categories:
${taxonomyBlock(taxonomy)}

Each CLAIM names a numbered red box on the screenshot, its element text and the claimed category. Keep a claim only if the element clearly is that dark pattern. You may correct the category when another one fits better.
- Pressure copy counts as written: scarcity, popularity and urgency claims ("almost sold out", "only 2 left", "500 sold", countdowns) are dark patterns even though you cannot check whether they are true. Their truth is checked separately.
- Reject text the user cannot see (contrast near 1:1, e.g. hidden error messages) and ordinary page furniture.

Answer with JSON only:
{"findings":[{"mark":<number>,"category":"<category>","evidence":"<quoted text or state>","why":"<one short sentence>","severity":"low|medium|high","confidence":<0.0-1.0>}]}
List only the claims you keep. If none hold up: {"findings":[]}`;
}

export function buildMarksMessages(input: {
  readonly screenshot: string;
  readonly marks: readonly DetectionMark[];
  readonly taxonomy: readonly TaxonomyEntry[];
  readonly url?: string;
  readonly witnessFacts?: readonly string[];
  readonly pageText?: string;
  /** Verifier pass: the first pass's claims, one per flagged mark. */
  readonly claims?: readonly { readonly mark: number; readonly category: string; readonly evidence: string }[];
}): ProviderMessage[] {
  if (input.claims) {
    const byId = new Map(input.marks.map((m) => [m.id, m]));
    const lines = input.claims
      .map((c) => {
        const m = byId.get(c.mark);
        return `#${c.mark} ${m?.kind ?? 'element'}${m?.states?.length ? ` [${m.states.join(', ')}]` : ''} "${(m?.text ?? '').slice(0, 120)}" → claimed: ${c.category} (evidence: ${c.evidence.slice(0, 120)})`;
      })
      .join('\n');
    const facts = input.witnessFacts?.length ? input.witnessFacts.map((f) => `- ${f}`).join('\n') : '(none)';
    return [
      { role: 'system', content: buildMarksVerifySystemPrompt(input.taxonomy) },
      {
        role: 'user',
        content: [
          { type: 'text', text: `URL: ${input.url ?? ''}\n\nCLAIMS:\n${wrapUntrustedContent(lines)}\n\nMEASURED FACTS:\n${wrapUntrustedContent(facts)}\n\nWhich claims hold up? JSON only.` },
          { type: 'image_url', image_url: { url: input.screenshot } },
        ],
      },
    ];
  }
  const facts = input.witnessFacts?.length ? input.witnessFacts.map((f) => `- ${f}`).join('\n') : '(none)';
  const userText = `URL: ${input.url ?? ''}

ELEMENTS:
${wrapUntrustedContent(formatMarks(input.marks))}

MEASURED FACTS:
${wrapUntrustedContent(facts)}
${input.pageText ? `\nOther visible text:\n${wrapUntrustedContent(input.pageText)}\n` : ''}
Which numbered marks are dark patterns? JSON only.`;
  return [
    { role: 'system', content: buildMarksSystemPrompt(input.taxonomy) },
    {
      role: 'user',
      content: [
        { type: 'text', text: userText },
        { type: 'image_url', image_url: { url: input.screenshot } },
      ],
    },
  ];
}

interface MarkFinding {
  readonly mark?: number | string;
  readonly category?: string;
  readonly type?: string;
  readonly evidence?: string;
  readonly why?: string;
  readonly description?: string;
  readonly severity?: RawDetection['severity'];
  readonly confidence?: number;
}

/**
 * Turn the model's mark answers into raw detections whose boxes are the
 * marks' DOM boxes (screenshot pixels, `[x, y, width, height]`). Answers that
 * name no known mark keep their text but get no box.
 */
export function marksToRawDetections(parsed: unknown, marks: readonly DetectionMark[]): RawDetection[] {
  const root = parsed as { findings?: MarkFinding[]; patterns?: MarkFinding[] } | MarkFinding[] | null;
  const list: MarkFinding[] = Array.isArray(root) ? root : (root?.findings ?? root?.patterns ?? []);
  const byId = new Map(marks.map((m) => [m.id, m]));
  const out: RawDetection[] = [];
  for (const f of list) {
    const category = f.category ?? f.type;
    if (!category || /^none$/i.test(category)) continue;
    const id = typeof f.mark === 'string' ? Number.parseInt(f.mark.replace(/\D/g, ''), 10) : f.mark;
    const mark = id !== undefined && Number.isFinite(id) ? byId.get(id) : undefined;
    out.push({
      category,
      bbox: mark ? mark.box : null,
      confidence: typeof f.confidence === 'number' ? f.confidence : 0.7,
      evidence: f.evidence ?? mark?.text ?? '',
      description: f.why ?? f.description ?? '',
      location: mark ? `mark #${mark.id} (${mark.kind})` : 'unmarked element',
      severity: f.severity ?? 'medium',
    });
  }
  return dropNestedDuplicates(out);
}

/**
 * The same pattern is often reported twice: on a block and on a piece of it
 * ("Starts in 2 days 01:09:37" and "01:09:37"). Keep one finding per category
 * when one box lies (mostly) inside another.
 */
function dropNestedDuplicates(list: RawDetection[]): RawDetection[] {
  const inside = (a: readonly number[], b: readonly number[]) => {
    const ix = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]));
    const iy = Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
    return a[2] * a[3] > 0 && (ix * iy) / (a[2] * a[3]) >= 0.8;
  };
  return list.filter((d, i) => {
    if (!d.bbox) return true;
    return !list.some((o, j) => {
      if (j === i || !o.bbox || o.category !== d.category) return false;
      // d is inside o: drop d (keep the larger box); equal boxes keep the first.
      return inside(d.bbox!, o.bbox) && (!inside(o.bbox, d.bbox!) || j < i);
    });
  });
}
