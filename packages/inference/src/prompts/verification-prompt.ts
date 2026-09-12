/**
 * @darkpatternhunter/inference — Second-pass verification prompt.
 *
 * Behaviorally equivalent: legacy `extraction.ts` (repurposed for verification).
 *
 * Asks the VLM to confirm whether the claimed pattern is actually present at
 * the claimed location, returning a binary verdict + reason.
 *
 * This is NEW in the sense that the legacy code did not have a dedicated
 * verification prompt — the legacy `extract.ts` was generic. The text below
 * is purpose-built for DPH verification.
 */

import type { DarkPatternCategory } from '@darkpatternhunter/domain';

/**
 * Build the verification system prompt.
 *
 * The system prompt asks the VLM to act as a verification judge: given a
 * claimed pattern (category + bbox + evidence), confirm whether it's
 * actually present in the screenshot.
 */
export function buildVerificationSystemPrompt(): string {
  return `You are a verification judge for dark pattern detections.

Given a screenshot, an optional DOM excerpt, and a claimed detection (category, bounding box, evidence), your job is to determine whether the claimed pattern is actually present at the claimed location.

Return ONLY valid JSON, no markdown, no explanation, with this exact schema:

{
  "confirmed": true | false,
  "reason": "1-2 sentences explaining your verdict",
  "adjustedConfidence": 0.0-1.0
}

Rules:
- "confirmed" is true ONLY if you can see concrete evidence of the claimed pattern in the screenshot at the claimed location.
- "adjustedConfidence" should reflect your confidence after re-examination. If the pattern is clearly visible, keep or raise the confidence. If the evidence is weak or the bbox doesn't match the visible content, lower the confidence.
- If the claimed category doesn't match what you see (e.g. the claim says "FOMO / Urgency" but the visible content is a "Scarcity & Popularity" pattern), set "confirmed" to false and explain in "reason".
- Be strict: a confirmation means you would defend this label in a peer review.`;
}

/**
 * Build the verification user prompt for a specific claimed detection.
 *
 * @param category - The claimed category.
 * @param bbox - The claimed bbox in pixel coords [x, y, w, h].
 * @param evidence - The claimed evidence text.
 * @param imageWidth - Screenshot width (for context).
 * @param imageHeight - Screenshot height (for context).
 * @param dom - Optional DOM excerpt.
 */
export function buildVerificationUserPrompt(
  category: DarkPatternCategory,
  bbox: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  evidence: string,
  imageWidth: number,
  imageHeight: number,
  dom?: string,
): string {
  const domExcerpt = dom ? `\nDOM excerpt (first 2000 chars):\n${dom.substring(0, 2000)}` : '';
  return `Verify the following claimed dark pattern detection.

Image dimensions: ${imageWidth}x${imageHeight} pixels.

Claimed detection:
- Category: ${category}
- Bounding box (x, y, width, height in pixels): [${bbox.x}, ${bbox.y}, ${bbox.width}, ${bbox.height}]
- Evidence: "${evidence}"
${domExcerpt}

Is this claimed pattern actually present at the claimed location in the screenshot? Return JSON with { confirmed, reason, adjustedConfidence }.`;
}
