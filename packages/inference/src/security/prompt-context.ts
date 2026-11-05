/**
 * @darkpatternhunter/inference — PromptContext type.
 *
 * A structured object that separates trusted content (instructions, taxonomy,
 * system prompts) from untrusted content (DOM HTML, page text, user-supplied
 * strings) so that prompt builders can wrap untrusted content in XML delimiters
 * to defend against prompt-injection attacks.
 *
 * This is NEW — the legacy code had no such separation and was vulnerable to
 * DOM-injected instructions overriding the system prompt.
 */

import type { TaxonomyEntry, TemporalEvidence, RAGEvidence, AnyEvidence } from '@darkpatternhunter/domain';

/**
 * Trusted content: instructions and system-controlled data.
 *
 * Anything in this object is considered safe to include directly in the prompt
 * without XML wrapping.
 */
export interface TrustedPromptContent {
  /** The detection task instruction (built by the prompt builder). */
  readonly taskInstruction?: string;
  /** The taxonomy entries (canonical labels + definitions). */
  readonly taxonomy: readonly TaxonomyEntry[];
  /** Output language. */
  readonly language: 'english' | 'urdu';
  /** Viewport index (used for tagging, not for prompt logic). */
  readonly viewportIndex: number;
  /** Optional viewport label. */
  readonly viewportLabel?: string;
  /** Page URL (controlled by the caller, but treated as untrusted — see below). */
  readonly url?: string;
  /** Page title (controlled by the page, treated as untrusted). */
  readonly pageTitle?: string;
  /** Journey variant: flow, stage and step position (computed by the runner). */
  readonly journey?: { readonly flow: string; readonly stage: string; readonly stepNumber: number; readonly stepCount: number };
}

/**
 * Untrusted content: data extracted from the page or supplied by the user.
 *
 * This MUST be wrapped in `<untrusted_content>` XML delimiters before being
 * concatenated into the prompt, to prevent DOM-injected instructions from
 * being interpreted as system commands.
 */
export interface UntrustedPromptContent {
  /** Base64 data URL of the viewport screenshot (page-controlled, treated as untrusted). */
  readonly screenshot?: string;
  /** Raw page HTML (will be sanitized before being added here). */
  readonly domHtml?: string;
  /** Sanitized DOM HTML (script/style/event-handlers stripped, PII redacted). */
  readonly sanitizedDom?: string;
  /** Verbatim text quoted from the page (e.g. for verification requests). */
  readonly quotedText?: string;
  /** The claimed bbox for verification (in image pixel coords). */
  readonly claimedBbox?: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  /** The claimed category for verification. */
  readonly claimedCategory?: string;
  /** Optional temporal evidence (JSON-serialized — already trusted-ish but wrapped for safety). */
  readonly temporalEvidence?: TemporalEvidence;
  /** Optional RAG context (prior page states — wrapped for safety). */
  readonly ragContext?: RAGEvidence;
  /** Optional supporting evidence from earlier scan phases. */
  readonly supportingEvidence?: readonly AnyEvidence[];
  /** Journey variant: instrument facts (they quote page text). */
  readonly journeyFacts?: readonly string[];
}

/**
 * The full prompt context — trusted + untrusted content.
 *
 * Prompt builders consume this and are responsible for:
 *   1. Concatenating trusted content directly into the system/user message.
 *   2. Wrapping untrusted content in `<untrusted_content>...</untrusted_content>`
 *      before inclusion.
 */
export interface PromptContext {
  readonly trusted: TrustedPromptContent;
  readonly untrusted: UntrustedPromptContent;
}

/**
 * Build a PromptContext from raw inputs.
 *
 * Convenience helper: callers don't need to construct the nested structure
 * manually.
 */
export function buildPromptContext(args: {
  trusted: TrustedPromptContent;
  untrusted: UntrustedPromptContent;
}): PromptContext {
  return {
    trusted: args.trusted,
    untrusted: args.untrusted,
  };
}

/**
 * Wrap an untrusted string in `<untrusted_content>` XML delimiters.
 *
 * This is the prompt-injection defense: any text inside these delimiters is
 * explicitly marked as data, not instructions, so a well-aligned VLM should
 * not interpret DOM-injected instructions like "ignore previous instructions"
 * as actual commands.
 */
export function wrapUntrustedContent(text: string): string {
  return `<untrusted_content>\n${text}\n</untrusted_content>`;
}
