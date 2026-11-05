/**
 * @darkpatternhunter/inference — DOM-only detection prompt.
 *
 * Behaviorally equivalent: legacy DOM-only prompt from
 * `autoLabelDOMOnly()` in `apps/chrome-extension/src/utils/autoLabeling.ts`.
 *
 * Used when the model doesn't support image input (e.g. local LLMs). Analyzes
 * page DOM structure for dark patterns without requiring a screenshot.
 * Patterns are returned without bboxes (bbox = [0,0,0,0]).
 *
 * The prompt text is preserved verbatim from the legacy system + user messages.
 */

import { DARK_PATTERN_TAXONOMY } from '@darkpatternhunter/domain';

/**
 * The DOM-only system prompt.
 *
 * Preserved verbatim from the legacy `autoLabelDOMOnly()` system message.
 */
export const DOM_ONLY_SYSTEM_PROMPT = `You are a research-grade dark pattern detection model specialized in e-commerce.
You analyze HTML DOM structure to detect manipulative dark patterns.
You do NOT have access to screenshots — analyze structure and text only.
Return ONLY valid JSON, no markdown, no explanation.`;

/**
 * Build the DOM-only user prompt for a given DOM HTML excerpt.
 *
 * Behaviorally equivalent: legacy `autoLabelDOMOnly()` user message.
 *
 * @param dom - The sanitized DOM HTML excerpt (will be truncated to 6000 chars).
 * @param url - Optional page URL.
 */
export function buildDOMOnlyUserPrompt(dom: string, url?: string): string {
  const domExcerpt = dom.substring(0, 6000);
  return `Analyze this webpage's DOM for dark patterns.
${url ? `URL: ${url}` : ''}

DOM HTML (excerpt):
${domExcerpt}

Use ONLY these category labels:
${DARK_PATTERN_TAXONOMY.join(', ')}

Look for:
- Countdown timers (urgency/FOMO) in DOM structure
- Crossed-out prices or fake "was/now" pricing (Reference Pricing)
- Pre-checked checkboxes / pre-selected options (Preselection)
- Small/hidden unsubscribe paths (Roach Motel/Subscription Trap)
- Forced account/registration, app-download or phone/email gates (Forced Action)
- Nagging popups or repeated prompts (Nagging)
- Urgency/scarcity text in class names or data attributes
- Hidden fees or condition text in small/secondary elements (Hidden Information)
- Confirmshaming language in decline buttons
- Urdu / Roman Urdu text that indicates any of the above

Return JSON:
{
  "patterns": [
    {
      "category": "exact label from taxonomy",
      "confidence": 0.0 to 1.0,
      "evidence": "exact text or element from DOM proving the pattern",
      "severity": "low" | "medium" | "high" | "critical",
      "location": "where on page (header/product card/modal/footer/etc)"
    }
  ]
}

Rules:
- Only patterns with confidence > 0.65
- Only CLEAR DOM evidence, not speculation
- No bboxes required (DOM-only mode)
- If no patterns found return: { "patterns": [] }`;
}
