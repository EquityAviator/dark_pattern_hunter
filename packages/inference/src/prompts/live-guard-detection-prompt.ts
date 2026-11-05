/**
 * @darkpatternhunter/inference — Live Guard detection prompt.
 *
 * Behaviorally equivalent: legacy Live Guard user-message prompt from
 * `apps/chrome-extension/src/extension/live-guard/index.tsx` (the system
 * message reuses the standard detection prompt; the user message adds RAG
 * context, temporal context, and flow-based detection rules).
 *
 * The prompt text is preserved verbatim from the legacy user-message content.
 * RAG context and temporal context strings are injected at build time.
 */

/**
 * Build the Live Guard user prompt.
 *
 * Behaviorally equivalent: legacy Live Guard `messages[1].content[0].text`
 * (the user-message text part). The system message is the standard
 * `DETECTION_PROMPT_ENGLISH`.
 *
 * @param url - Page URL.
 * @param viewportLabel - Human-readable viewport label (e.g. "Header", "Footer").
 * @param ragContextString - Pre-formatted RAG context string (already wrapped
 *   in `=== RETRIEVED SESSION CONTEXT (RAG) ===` delimiters). Empty string if
 *   no RAG context.
 * @param temporalContextString - Pre-formatted temporal context string (already
 *   wrapped in `=== TEMPORAL OBSERVER CONTEXT ===` delimiters). Empty string if
 *   no temporal evidence.
 */
export function buildLiveGuardUserPrompt(
  url: string,
  viewportLabel: string,
  ragContextString: string = '',
  temporalContextString: string = '',
): string {
  return `Analyze this webpage viewport for dark patterns in real-time.

URL: ${url}
Viewport Label: ${viewportLabel}
${ragContextString}
${temporalContextString}
This is a live scan for consumer protection. Focus on patterns that:
1. Create urgency or scarcity (fake timers, countdowns)
2. Hide important information (small print, hidden costs)
3. Make it difficult to opt-out or cancel
4. Use deceptive design to manipulate user choices

FLOW-BASED DETECTION RULES (CRITICAL):
- SNEAKING: Compare the prices shown on this page with the prices listed in the "RETRIEVED SESSION CONTEXT". If the total price has silently increased (due to hidden fees/taxes added late in the checkout flow), flag it as "Sneaking".
- OBSTRUCTION & ROACH MOTEL: Check the "RETRIEVED SESSION CONTEXT". If the user has visited multiple consecutive 'Settings' or 'Cancellation' pages, or if they are currently trapped in a multi-step flow just to delete an account or cancel a subscription, flag it as "Obstruction" or "Roach Motel" depending on severity.
- FORCED ACTION: If the current page blocks the user from browsing/checking out and forces an account creation, app install or personal data, flag it as "Forced Action".
- PRESELECTION: A checkbox, switch or option already chosen for the user (insurance, donation, membership, marketing consent, pricier delivery) is "Preselection".

For each detected pattern, provide a counterMeasure field with actionable advice for the user.

IMPORTANT: Return STRICT JSON with this exact structure:
{
  "patterns": [
    {
      "type": "Pattern Type — must be one of the 19-category taxonomy labels",
      "description": "Brief description",
      "severity": "low|medium|high|critical",
      "location": "Where on the page (include relative position like top/middle/bottom and nearby anchor such as price/header/checkout/footer)",
      "evidence": "Exact visible UI quote PLUS nearby context so the element is unique in this viewport (avoid generic labels alone)",
      "confidence": 0.0-1.0,
      "bbox": [x1, y1, x2, y2],
      "counterMeasure": "Actionable advice for user"
    }
  ],
  "summary": {
    "total_patterns": 0,
    "prevalence_score": 0.0,
    "primary_categories": []
  }
}

Bounding box (REQUIRED for every pattern):
- Return bounding boxes that are:
  - TIGHT: Only cover the deceptive UI element, not surrounding containers
  - PRECISE: Avoid extra whitespace or padding
  - SPECIFIC: Focus on the clickable or visible deceptive component (button, label, timer, text)
- "bbox" MUST be [x1, y1, x2, y2] normalized to [0,1000] for THIS screenshot only.
- Rules:
  - x2 > x1 and y2 > y1
  - Minimum size: at least 20 units in width and height
  - Do NOT return full-width or full-screen boxes
  - Do NOT include entire sections or containers
  - If unsure, return the smallest reasonable region

EVIDENCE QUALITY RULES (MANDATORY):
- Avoid generic evidence like "Add to Cart" by itself.
- Include nearby context (price, quantity, discount line, header label, etc.).
- Include relative placement in either location or evidence.`;
}

/**
 * Format the RAG context string.
 *
 * Behaviorally equivalent: legacy Live Guard `ragContextString` construction.
 *
 * @param contextItems - Array of prior page states (each with url, detected_patterns, dom_text).
 */
export function formatRagContextString(
  contextItems: ReadonlyArray<{
    readonly url: string;
    readonly detected_patterns: readonly unknown[];
    readonly dom_text: string;
  }>,
): string {
  if (contextItems.length === 0) return '';
  const items = contextItems.map((c, idx) => ({
    step: idx + 1,
    url: c.url,
    detected_patterns: c.detected_patterns,
    page_text_summary: c.dom_text,
  }));
  return `
=== RETRIEVED SESSION CONTEXT (RAG) ===
${JSON.stringify(items, null, 2)}
=======================================
INSTRUCTION: Analyze the current viewport screenshot. Compare it against the RETRIEVED SESSION CONTEXT history above to detect multi-step inconsistencies, hidden fees/charges, changed pricing, forced registration, or deceptive defaults.
`;
}

/**
 * Format the temporal context string.
 *
 * Behaviorally equivalent: legacy Live Guard `temporalContextString` construction.
 *
 * @param temporalContext - The raw temporal context text (from the temporal observer).
 */
export function formatTemporalContextString(temporalContext: string): string {
  if (!temporalContext || temporalContext === 'No temporal anomalies detected.') {
    return '';
  }
  return `\n=== TEMPORAL OBSERVER CONTEXT ===\n${temporalContext}\n=================================\nINSTRUCTION: The temporal observer detected the anomalies above. If a timer is ticking, explicitly flag it as FOMO / Urgency. If a popup re-appeared, flag it as Nagging.\n`;
}
