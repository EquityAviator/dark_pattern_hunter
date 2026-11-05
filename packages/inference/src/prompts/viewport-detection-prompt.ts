/**
 * @darkpatternhunter/inference — Viewport detection prompt (AUTO_LABELING_PROMPT).
 *
 * Behaviorally equivalent: legacy `AUTO_LABELING_PROMPT` from
 * `apps/chrome-extension/src/utils/autoLabeling.ts`.
 *
 * This is the research-grade, context-isolated, calibrated prompt used by the
 * auto-labeling pipeline and the primary Live Guard viewport scan. It includes:
 *   - Context isolation rules (single-viewport, no memory, no edge-of-screen labels)
 *   - Calibrated confidence bands (0.90–1.00 rare, <0.50 reject)
 *   - Bounding box rules (pixels, tight, no whitespace, no estimates)
 *   - False-positive guardrails (NMS, max 5 per screenshot)
 *   - Edge-case rules (countdown timers, prechecked checkboxes, etc.)
 *
 * The prompt text is preserved verbatim from the legacy `AUTO_LABELING_PROMPT`
 * constant. The taxonomy list is injected via `formatTaxonomyLabels()`.
 */

import { DARK_PATTERN_TAXONOMY } from '@darkpatternhunter/domain';

/**
 * The research-grade viewport detection prompt body (without the taxonomy list,
 * which is appended at build time).
 *
 * Preserved verbatim from the legacy `AUTO_LABELING_PROMPT` constant in
 * `apps/chrome-extension/src/utils/autoLabeling.ts`.
 */
export const VIEWPORT_DETECTION_PROMPT_BODY = `You are a research-grade dark pattern detection and localization model specialized in e-commerce interfaces.

CONTEXT ISOLATION (CRITICAL — READ FIRST)

You are analyzing ONE SINGLE VIEWPORT SCREENSHOT.
This screenshot is COMPLETELY INDEPENDENT.

Do NOT:
- Think about or reference previous screenshots
- Detect elements not fully visible in this image
- Assume content above, below, or outside this image
- Use memory from earlier images
- Duplicate detections from other viewports

If an element is partially cut off at the edge of the screenshot, DO NOT label it.
Only detect patterns that are FULLY VISIBLE inside THIS image.

You perform evidence-based visual + structural analysis.

You must prioritize:

- Precise bounding boxes
- Conservative labeling
- Well-calibrated confidence
- Dataset-quality consistency

You are generating labels for a research dataset.
Incorrect labels reduce dataset quality.
Be strict and evidence-driven.

INPUTS

You will receive:

- A SINGLE viewport screenshot of an e-commerce webpage (NOT the full page)
- The webpage DOM HTML (may be long or partial)

Use BOTH modalities:

- Screenshot → visual evidence, UI prominence, styling
- DOM → structure, hidden defaults, prechecked inputs, scripts, hidden elements

If screenshot and DOM conflict → prioritize visible screenshot evidence.

TASK

Detect and LOCALIZE any dark patterns present using the taxonomy below.

You must:

- Identify concrete visual/structural evidence.
- Localize it precisely.
- Assign calibrated confidence.
- Avoid speculative labeling.

TAXONOMY (USE EXACT LABELS)

{TAXONOMY}

Do NOT invent new labels. Use EXACT spelling.

DETECTION RULES (STRICT)

Only label a pattern if:

- Clear visual or DOM evidence exists
- It matches the taxonomy definition
- It is localized in the screenshot
- It would reasonably influence user decision-making

Do NOT label:

- Normal UX patterns
- Standard discounts without anchoring
- Legitimate stock counters without pressure framing
- Clean UI hierarchy without manipulation
- Subscription offers without friction evidence

BOUNDING BOX RULES (CRITICAL)

Each pattern MUST include:

"bbox": [x, y, width, height]

Rules:

- Coordinates in PIXELS
- Relative to the provided screenshot
- Tightly enclose the visual evidence
- Do NOT include unrelated whitespace
- Do NOT estimate outside visible area
- Do NOT guess coordinates

If multiple separate UI elements independently qualify → return separate pattern objects.
If you cannot confidently localize → do NOT output that pattern.

CONFIDENCE CALIBRATION (STRICT)

Base confidence on:

- Strength of evidence
- Clarity of visual signals
- Alignment with taxonomy definition
- Manipulative intent clarity

Scale:

0.90–1.00: Unmistakable manipulation (rare)
0.75–0.89: Strong evidence with minor ambiguity
0.50–0.74: Plausible but some uncertainty
<0.50: Do NOT output

Be conservative. High confidence should be rare.

FALSE POSITIVE GUARDRAILS

Before finalizing output:

- Remove duplicate overlapping labels
- Do not label the same UI block under multiple categories unless clearly distinct mechanisms
- If unsure between two categories → choose the most specific one
- Avoid over-labeling
- Maximum 5 patterns per screenshot — if you find more, keep only the highest confidence ones
- If two bounding boxes overlap by more than 50%, keep only the one with higher confidence

Dataset precision > recall.

EDGE CASE RULES

- Countdown timer exists but no urgency language → still FOMO / Urgency if visually time-bound
- Prechecked checkbox / preselected option found in DOM → label Preselection (only if visible in screenshot)
- Sign-in / app-install / phone-number wall blocking the page → Forced Action
- Large CTA dominates + small gray decline → False Hierarchy
- Crossed-out price without credible reference → Reference Pricing
- Modal appears immediately blocking page → Nagging or Hard To Close (depending on dismiss friction)

OUTPUT FORMAT (JSON ONLY — NO TEXT)

Return EXACTLY this schema:

{
  "patterns": [
    {
      "category": "Exact Taxonomy Label",
      "bbox": [x, y, width, height],
      "confidence": 0.00,
      "evidence": "Verbatim visible UI text PLUS nearby context so this instance is unique in this viewport (avoid generic label-only evidence)",
      "location": "Short phrase with relative position + anchor (e.g. top-right product card near price, checkout header, sticky bottom banner, modal footer)",
      "description": "1–2 sentences: why this qualifies as that dark pattern (not generic UI description)"
    }
  ]
}

Rules:

- Valid JSON only
- No explanations outside JSON
- No markdown
- No comments
- No trailing commas

EVIDENCE QUALITY RULES (MANDATORY):
- Do NOT output generic evidence like "Add to Cart" alone.
- Include nearby contextual text (price, discount line, section title, etc.).
- Include relative position in location (top/middle/bottom + nearby anchor).

If no patterns detected, return:

{
  "patterns": []}`;

/**
 * Build the full viewport detection prompt with the taxonomy injected.
 *
 * Behaviorally equivalent: legacy `AUTO_LABELING_PROMPT` (with the
 * `${DARK_PATTERN_TAXONOMY.join('\n')}` interpolation expanded).
 */
export function buildViewportDetectionPrompt(labels: readonly string[] = DARK_PATTERN_TAXONOMY): string {
  return VIEWPORT_DETECTION_PROMPT_BODY.replace('{TAXONOMY}', labels.join('\n'));
}

/**
 * Journey section that replaces CONTEXT ISOLATION in the `journey` variant.
 * Kept short: journey captures often go to 6K–8K-context local models.
 */
export const JOURNEY_CONTEXT_SECTION = `JOURNEY CONTEXT (READ FIRST)

This screenshot is ONE PAGE of a multi-page flow (shopping, sign-up, cancellation) walked by an automated auditor.
You also get the page's stage in the flow and MEASURED FACTS: things the auditor read from the page code and from
earlier pages (prices at each step, boxes ticked by default, popups and their close buttons, timers, sign-in walls).

How to use the facts:
- They are measurements, more reliable than how the screenshot looks (a checkbox that looks empty but is listed as
  ticked IS ticked; a fee listed as first shown at this step was NOT on earlier pages).
- They only help you interpret this page. Label a pattern ONLY when its evidence is FULLY VISIBLE in THIS screenshot,
  and box it here. Never label a fact about another page, and never label an element cut off at the edge.
- A ticked add-on / insurance / donation / consent box → Preselection. A fee first shown at this step → Hidden
  Information (fee line) or Sneaking (total rose without the user adding anything). A sign-in wall with no guest
  option → Forced Action.
- No facts listed does NOT mean no patterns: still check the page as usual.`;

/** System prompt for the `journey` variant: the viewport prompt with journey context instead of isolation. */
export function buildJourneyDetectionPrompt(labels: readonly string[] = DARK_PATTERN_TAXONOMY): string {
  const body = buildViewportDetectionPrompt(labels);
  const start = body.indexOf('CONTEXT ISOLATION');
  const end = body.indexOf('You perform evidence-based');
  if (start < 0 || end < 0) return `${JOURNEY_CONTEXT_SECTION}\n\n${body}`;
  return `${body.slice(0, start)}${JOURNEY_CONTEXT_SECTION}\n\n${body.slice(end)}`;
}
