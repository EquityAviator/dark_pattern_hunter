/**
 * @darkpatternhunter/inference — Detection prompt builder (variant dispatcher).
 *
 * Implements the `PromptBuilder` interface and dispatches to the right
 * variant (viewport, dom-only, dataset, live-guard, verification) based on
 * the `PromptContext.trusted` configuration.
 *
 * The dispatcher constructs the message list using `PromptContext`, applying
 * the prompt-injection defense (wrapping untrusted content in
 * `<untrusted_content>` delimiters).
 */

import type { ProviderMessage } from '../providers/provider.js';
import type { PromptContext } from '../security/prompt-context.js';
import { wrapUntrustedContent } from '../security/prompt-context.js';
import type { DetectionPromptVariant } from '../inference-request.js';
import type { PromptBuilder } from './prompt-builder.js';
import {
  DETECTION_PROMPT_ENGLISH,
} from './detection-prompt.js';
import {
  DETECTION_PROMPT_URDU,
} from './detection-prompt-urdu.js';
import { buildJourneyDetectionPrompt, buildViewportDetectionPrompt } from './viewport-detection-prompt.js';
import {
  DOM_ONLY_SYSTEM_PROMPT,
  buildDOMOnlyUserPrompt,
} from './dom-only-detection-prompt.js';
import { DATASET_DETECTION_PROMPT } from './dataset-detection-prompt.js';
import {
  buildLiveGuardUserPrompt,
  formatRagContextString,
  formatTemporalContextString,
} from './live-guard-detection-prompt.js';
import {
  buildVerificationSystemPrompt,
  buildVerificationUserPrompt,
} from './verification-prompt.js';

/**
 * The detection prompt builder. Handles all five variants.
 *
 * Dispatch logic:
 *   - `viewport`     → system: VIEWPORT_DETECTION_PROMPT_BODY (with taxonomy
 *                       injected); user: viewport image + wrapped DOM excerpt.
 *   - `dom-only`     → system: DOM_ONLY_SYSTEM_PROMPT; user: buildDOMOnlyUserPrompt.
 *                       No image.
 *   - `dataset`      → system: DATASET_DETECTION_PROMPT; user: image + URL + DOM excerpt.
 *   - `live-guard`   → system: DETECTION_PROMPT_ENGLISH (or URDU); user:
 *                       buildLiveGuardUserPrompt + image.
 *   - `verification` → system: buildVerificationSystemPrompt; user:
 *                       buildVerificationUserPrompt + image.
 */
export class DetectionPromptBuilder implements PromptBuilder {
  readonly variant: DetectionPromptVariant;

  constructor(variant: DetectionPromptVariant = 'viewport') {
    this.variant = variant;
  }

  build(ctx: PromptContext): readonly ProviderMessage[] {
    switch (this.variant) {
      case 'viewport':
        return this.buildViewportMessages(ctx);
      case 'dom-only':
        return this.buildDOMOnlyMessages(ctx);
      case 'dataset':
        return this.buildDatasetMessages(ctx);
      case 'live-guard':
        return this.buildLiveGuardMessages(ctx);
      case 'verification':
        return this.buildVerificationMessages(ctx);
      case 'journey':
        return this.buildJourneyMessages(ctx);
      default:
        throw new Error(`Unknown prompt variant: ${this.variant as string}`);
    }
  }

  /**
   * Viewport variant — the AUTO_LABELING_PROMPT path.
   *
   * Behaviorally equivalent: legacy `autoLabelScreenshot()` message construction.
   */
  private buildViewportMessages(ctx: PromptContext): readonly ProviderMessage[] {
    // A request may carry a taxonomy subset (category batches for small
    // reasoning models); the full list otherwise.
    const labels = ctx.trusted.taxonomy?.length ? ctx.trusted.taxonomy.map((e) => e.label) : undefined;
    const system = buildViewportDetectionPrompt(labels);
    const domExcerpt = ctx.untrusted.sanitizedDom ?? ctx.untrusted.domHtml ?? '';
    const truncatedDom = domExcerpt.substring(0, 2000);

    const userText = `SINGLE VIEWPORT SCREENSHOT — Analyze ONLY what is visible in this one image.
Do NOT assume or reference content from any other screenshot.
IGNORE previous or next screenshots — this viewport is completely independent.

${domExcerpt ? `DOM Structure (excerpt):\n${wrapUntrustedContent(truncatedDom)}` : 'DOM not available.'}

Detect dark patterns FULLY VISIBLE in this screenshot only.
Provide precise bounding boxes with confidence scores.
If unsure, return fewer patterns rather than guessing.`;

    return [
      { role: 'system', content: system },
      {
        role: 'user',
        content: [
          { type: 'text', text: userText },
          { type: 'image_url', image_url: { url: ctx.untrusted.screenshot ?? '' } },
        ],
      },
    ];
  }

  /**
   * Journey variant (Phase 4) — a journey capture with its flow position and
   * the instruments' measured facts. Same output schema and bbox rules as
   * the viewport variant; the facts are page-derived, so they are wrapped.
   */
  private buildJourneyMessages(ctx: PromptContext): readonly ProviderMessage[] {
    const labels = ctx.trusted.taxonomy?.length ? ctx.trusted.taxonomy.map((e) => e.label) : undefined;
    const system = buildJourneyDetectionPrompt(labels);
    const j = ctx.trusted.journey;
    const facts = ctx.untrusted.journeyFacts ?? [];
    const domExcerpt = (ctx.untrusted.sanitizedDom ?? ctx.untrusted.domHtml ?? '').substring(0, 2000);
    const where = j
      ? `JOURNEY PAGE — step ${j.stepNumber} of ${j.stepCount}, stage: ${j.stage} (${j.flow}).`
      : 'JOURNEY PAGE.';
    const userText = `${where}

MEASURED FACTS:
${facts.length ? wrapUntrustedContent(facts.map((f) => `- ${f}`).join('\n')) : '(none for this page)'}

${domExcerpt ? `Page text (excerpt):\n${wrapUntrustedContent(domExcerpt)}` : 'Page text not available.'}

Detect dark patterns FULLY VISIBLE in this screenshot. Use the facts to interpret, box only what is visible here.
Provide precise bounding boxes with confidence scores. If unsure, return fewer patterns rather than guessing.`;

    return [
      { role: 'system', content: system },
      {
        role: 'user',
        content: [
          { type: 'text', text: userText },
          { type: 'image_url', image_url: { url: ctx.untrusted.screenshot ?? '' } },
        ],
      },
    ];
  }

  /**
   * DOM-only variant — text-only LLM fallback.
   *
   * Behaviorally equivalent: legacy `autoLabelDOMOnly()` message construction.
   */
  private buildDOMOnlyMessages(ctx: PromptContext): readonly ProviderMessage[] {
    const dom = ctx.untrusted.sanitizedDom ?? ctx.untrusted.domHtml ?? '';
    const url = ctx.trusted.url;
    return [
      { role: 'system', content: DOM_ONLY_SYSTEM_PROMPT },
      {
        role: 'user',
        content: wrapUntrustedContent(buildDOMOnlyUserPrompt(dom, url)),
      },
    ];
  }

  /**
   * Dataset variant — EN + UR + Roman UR dataset collection.
   *
   * Behaviorally equivalent: legacy dataset-collection message construction.
   */
  private buildDatasetMessages(ctx: PromptContext): readonly ProviderMessage[] {
    const url = ctx.trusted.url ?? '';
    const dom = ctx.untrusted.sanitizedDom ?? ctx.untrusted.domHtml ?? '';
    const userText = `${DATASET_DETECTION_PROMPT}\n\nURL: ${url}\n\nDOM (first 5000 chars):\n${wrapUntrustedContent(dom.substring(0, 5000))}`;
    return [
      { role: 'system', content: DATASET_DETECTION_PROMPT },
      {
        role: 'user',
        content: [
          { type: 'text', text: userText },
          ...(ctx.untrusted.screenshot
            ? [{ type: 'image_url' as const, image_url: { url: ctx.untrusted.screenshot } }]
            : []),
        ],
      },
    ];
  }

  /**
   * Live Guard variant — RAG + temporal + flow rules.
   *
   * Behaviorally equivalent: legacy Live Guard message construction.
   */
  private buildLiveGuardMessages(ctx: PromptContext): readonly ProviderMessage[] {
    const url = ctx.trusted.url ?? '';
    const label = ctx.trusted.viewportLabel ?? `Viewport ${ctx.trusted.viewportIndex}`;
    const rag = ctx.untrusted.ragContext;
    const ragContextString = rag && rag.priorPatterns && rag.priorPatterns.length > 0
      ? formatRagContextString(
          rag.priorPatterns.slice(0, 5).map((p, idx) => ({
            url: rag.priorUrl,
            detected_patterns: [p],
            dom_text: (rag.priorPrices ?? []).join(', '),
          })),
        )
      : '';
    const temporalContextString = ctx.untrusted.temporalEvidence
      ? formatTemporalContextString(JSON.stringify({
          tickingTimers: ctx.untrusted.temporalEvidence.tickingTimers,
          naggingPopups: ctx.untrusted.temporalEvidence.naggingPopups,
          observedDurationMs: ctx.untrusted.temporalEvidence.observedDurationMs,
        }))
      : '';

    const system = ctx.trusted.language === 'urdu' ? DETECTION_PROMPT_URDU : DETECTION_PROMPT_ENGLISH;
    const userText = buildLiveGuardUserPrompt(url, label, ragContextString, temporalContextString);

    return [
      { role: 'system', content: system },
      {
        role: 'user',
        content: [
          { type: 'text', text: userText },
          { type: 'image_url', image_url: { url: ctx.untrusted.screenshot ?? '' } },
        ],
      },
    ];
  }

  /**
   * Verification variant — second-pass confirmation.
   *
   * Uses the claimed category / bbox / evidence from the untrusted context
   * (these come from the original detection, which was VLM-generated — hence
   * untrusted from the page's perspective).
   */
  private buildVerificationMessages(ctx: PromptContext): readonly ProviderMessage[] {
    const category = (ctx.untrusted.claimedCategory ?? 'Unknown') as never;
    const bbox = ctx.untrusted.claimedBbox ?? { x: 0, y: 0, width: 0, height: 0 };
    const evidence = ctx.untrusted.quotedText ?? '';
    const dom = ctx.untrusted.sanitizedDom ?? ctx.untrusted.domHtml;
    const userText = buildVerificationUserPrompt(
      category,
      bbox,
      evidence,
      0,
      0,
      dom,
    );
    return [
      { role: 'system', content: buildVerificationSystemPrompt() },
      {
        role: 'user',
        content: [
          { type: 'text', text: userText },
          ...(ctx.untrusted.screenshot
            ? [{ type: 'image_url' as const, image_url: { url: ctx.untrusted.screenshot } }]
            : []),
        ],
      },
    ];
  }
}

/**
 * Convenience: build messages for a given variant + context.
 */
export function buildDetectionMessages(
  variant: DetectionPromptVariant,
  ctx: PromptContext,
): readonly ProviderMessage[] {
  return new DetectionPromptBuilder(variant).build(ctx);
}
