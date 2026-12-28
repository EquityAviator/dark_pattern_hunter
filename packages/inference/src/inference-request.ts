/**
 * @darkpatternhunter/inference — Detection request types.
 *
 * DetectionRequest is the input to `DetectionInferenceService.detect()`.
 * It contains everything the inference layer needs to make a detection call:
 * screenshot, sanitized DOM, viewport metadata, taxonomy, language, optional
 * temporal/RAG context (for Live Guard), and the resolved model config.
 */

import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import type {
  DarkPatternCategory,
  TaxonomyEntry,
  AnyEvidence,
  TemporalEvidence,
  RAGEvidence,
} from '@darkpatternhunter/domain';

/**
 * The language the VLM should respond in. The legacy `analysisEngine.ts`
 * supports 'english' and 'urdu'; the dataset prompt also covers Roman Urdu
 * (written in Latin script) but that is handled inside the prompt text
 * itself rather than as a separate language flag.
 */
export type DetectionLanguage = 'english' | 'urdu';

/** Coordinate space the prompt asks the model to return bboxes in. */
export type BboxSpace = 'auto' | 'normalized01000' | 'pixelXYWH';

/**
 * Which prompt variant to use.
 *
 * - `viewport`        — AUTO_LABELING_PROMPT (research-grade, context isolation,
 *                       NMS rules, FP guardrails). Used by the auto-labeling
 *                       pipeline and the primary Live Guard viewport scan.
 * - `dom-only`        — Text-only LLM fallback when the model doesn't support
 *                       images. No bboxes.
 * - `dataset`         — EN + UR + Roman UR dataset collection prompt (used by
 *                       the dataset collection UI for Pakistani e-commerce).
 * - `live-guard`      — Live Guard prompt with RAG + temporal + flow rules.
 * - `verification`    — Second-pass verification prompt (used by
 *                       `DetectionInferenceService.verify()`).
 */
export type DetectionPromptVariant =
  | 'viewport'
  | 'dom-only'
  | 'dataset'
  | 'live-guard'
  | 'verification'
  | 'journey'
  | 'marks';

/**
 * A numbered candidate element drawn on the screenshot (Set-of-Mark). Boxes
 * come from the page's DOM, in screenshot pixels, so the model only has to
 * name which mark is a dark pattern, not draw a box.
 */
export interface DetectionMark {
  /** The number drawn on the screenshot. */
  readonly id: number;
  /** [x, y, width, height] in screenshot pixels. */
  readonly box: readonly [number, number, number, number];
  /** Element kind, e.g. button, checkbox, link, text, price, timer. */
  readonly kind: string;
  /** Visible text (trimmed). */
  readonly text: string;
  /** Measured state, e.g. 'checked', 'strikethrough', 'small text', 'disabled'. */
  readonly states?: readonly string[];
}

/**
 * Where a journey capture sits in its flow, and what the journey's
 * instruments measured (Phase 4 `journey` prompt variant).
 */
export interface JourneyPromptContext {
  /** Script title, e.g. "J1 · Purchase funnel". */
  readonly flow: string;
  /** Funnel stage of this page, e.g. "checkout". */
  readonly stage: string;
  readonly stepNumber: number;
  readonly stepCount: number;
  /**
   * Measured facts, one per line (price ledger, ticked defaults, popups,
   * timers, sign-in gate). They quote page text, so they are wrapped as
   * untrusted content.
   */
  readonly facts: readonly string[];
}

/**
 * Input to a single detection inference call.
 *
 * Behavioral note: the legacy `autoLabelScreenshot()` function captured the
 * screenshot base64, DOM HTML, model name, and image dimensions. The legacy
 * `analyzeStoredEntry()` added URL + page title + timestamp. The legacy Live
 * Guard call added URL + viewport label + RAG context + temporal context.
 * `DetectionRequest` unifies all of these into one explicit type.
 */
export interface DetectionRequest {
  /** Base64 data URL of the viewport screenshot (e.g. `data:image/png;base64,...`). */
  readonly screenshot: string;
  /** Sanitized DOM HTML (script/style/event-handlers stripped, PII redacted). Optional for vision-only calls. */
  readonly dom?: string;
  /** Page URL (for context — not used to fetch anything). */
  readonly url?: string;
  /** Page title (for context). */
  readonly pageTitle?: string;
  /** Viewport index within the scan session (0-based). */
  readonly viewportIndex: number;
  /** Optional human-readable viewport label (e.g. "Header", "Footer"). */
  readonly viewportLabel?: string;
  /** Screenshot pixel width — used by bbox normalization. */
  readonly imageWidth: number;
  /** Screenshot pixel height — used by bbox normalization. */
  readonly imageHeight: number;
  /** Output language for the VLM. */
  readonly language: DetectionLanguage;
  /** Which prompt variant to use. Defaults to `viewport`. */
  readonly promptVariant?: DetectionPromptVariant;
  /** The taxonomy entries to expose to the VLM. */
  readonly taxonomy: readonly TaxonomyEntry[];
  /** Active scan session ID (for tagging detections). */
  readonly scanSessionId: string;
  /** Optional temporal evidence (ticking timers, nagging popups) — used by Live Guard. */
  readonly temporalEvidence?: TemporalEvidence;
  /** Optional RAG context (prior page states, prior patterns, prior prices). */
  readonly ragContext?: RAGEvidence;
  /** Flow position and measured facts for the `journey` variant. */
  readonly journeyContext?: JourneyPromptContext;
  /** Optional supporting evidence from previous phases (DOM, interaction, visual). */
  readonly supportingEvidence?: readonly AnyEvidence[];
  /**
   * Which coordinate space the prompt instructs the model to return bboxes in.
   * - `auto` (default) — apply the legacy heuristics (0–1000 detection only for
   *   large images, pixel corners otherwise).
   * - `normalized01000` — the prompt explicitly requires `[x1,y1,x2,y2]` in
   *   0–1000 normalized space (Live Guard prompt); always convert.
   * - `pixelXYWH` — the prompt explicitly requires `[x, y, width, height]` in
   *   image pixels (viewport + dataset prompts); take it as-is (clamped only).
   */
  readonly bboxSpace?: BboxSpace;
  /**
   * What to do when a reasoning model spends the whole answer on thinking.
   * - `no-think` (default): retry once with thinking switched off.
   * - `none`: throw `ThinkingTruncatedError` so the caller can retry its own
   *   way first (e.g. smaller category batches, thinking still on).
   */
  readonly thinkingFallback?: 'no-think' | 'none';
  /**
   * `off` asks a reasoning model to answer directly from the first call
   * (short constrained answers: marks labelling, verification of a mark).
   */
  readonly thinking?: 'on' | 'off';
  /** Numbered DOM candidates for the `marks` variant. */
  readonly marks?: readonly DetectionMark[];
  /** Measured facts about this page (instruments), one per line, for `marks`. */
  readonly witnessFacts?: readonly string[];
  /**
   * Verifier pass for `marks`: the first pass's claims. The model keeps only
   * the claims that hold up; detections are built from what it keeps.
   */
  readonly markClaims?: readonly { readonly mark: number; readonly category: string; readonly evidence: string }[];
  /** Resolved model configuration (provider, model name, vlMode, etc.). */
  readonly modelConfig: DPHModelConfig;
}

/**
 * Request to verify a previously-detected pattern with a second-pass model call.
 *
 * Used by `DetectionInferenceService.verify()`. The verification prompt asks the
 * VLM to confirm whether the claimed pattern is actually present at the claimed
 * location, returning a binary verdict + reason.
 */
export interface VerificationRequest {
  /** The original screenshot (base64 data URL). */
  readonly screenshot: string;
  /** Sanitized DOM HTML (optional). */
  readonly dom?: string;
  /** The category being verified. */
  readonly category: DarkPatternCategory;
  /** The bbox claimed by the original detection (in image pixels). */
  readonly bbox: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  /** The evidence text claimed by the original detection. */
  readonly evidence: string;
  /** Screenshot dimensions. */
  readonly imageWidth: number;
  readonly imageHeight: number;
  /** Output language. */
  readonly language: DetectionLanguage;
  /** Taxonomy entries (for definition lookup). */
  readonly taxonomy: readonly TaxonomyEntry[];
  /** Resolved model configuration. */
  readonly modelConfig: DPHModelConfig;
}
