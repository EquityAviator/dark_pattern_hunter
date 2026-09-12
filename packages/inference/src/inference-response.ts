/**
 * @darkpatternhunter/inference — Detection response types.
 *
 * DetectionResponse is the output of `DetectionInferenceService.detect()`.
 * It contains normalized DarkPatternDetection objects (using the domain types)
 * plus token usage and latency metadata.
 */

import type {
  DarkPatternCategory,
  DetectionConfidence,
  DetectionSeverity,
  BoundingBox,
} from '@darkpatternhunter/domain';

/**
 * A single raw detection as returned by the VLM (post-parsing, pre-validation).
 *
 * This is the intermediate shape: the VLM's JSON parsed into a typed object.
 * The `validateAutoLabel` step (response-validator.ts) then applies bbox
 * heuristics and confidence filtering to produce a `ValidatedDetection`.
 */
export interface RawDetection {
  /** Category label (will be normalized via ALTERNATE_LABEL_MAP). */
  readonly category?: string;
  /** Some prompts use `type` instead of `category`. */
  readonly type?: string;
  /** Bounding box — interpretation depends on vlMode (see bbox-normalizer.ts). */
  readonly bbox?: readonly [number, number, number, number] | null;
  /** Confidence 0.0–1.0. */
  readonly confidence?: number;
  /** Some prompts return `modelConfidence` instead of `confidence`. */
  readonly modelConfidence?: number;
  /** Verbatim visible UI text proving the pattern. */
  readonly evidence?: string;
  /** Where on the page (e.g. "top-right product card near price"). */
  readonly location?: string;
  /** Why this qualifies as that dark pattern. */
  readonly description?: string;
  /** Severity level. */
  readonly severity?: DetectionSeverity;
  /** Some prompts return an element_hint instead of a location. */
  readonly element_hint?: string | null;
  /** Optional counter-measure advice (Live Guard prompt). */
  readonly counterMeasure?: string;
}

/**
 * The raw parsed VLM response — either a `patterns` array (most prompts) or a
 * single strict-object schema (some models force a single-object response).
 *
 * Behaviorally equivalent to the legacy `AutoLabelingResponse` interface.
 */
export interface RawDetectionResponse {
  readonly patterns?: readonly RawDetection[];
  /** Strict single-object schema compatibility. */
  readonly type?: string;
  readonly confidence?: number;
  readonly modelConfidence?: number;
  readonly bbox?: readonly [number, number, number, number] | null;
  readonly description?: string | null;
  readonly severity?: DetectionSeverity;
  readonly evidence?: string | null;
  readonly location?: string | null;
  readonly element_hint?: 'button' | 'text' | 'badge' | 'banner' | null;
  /** Optional summary block (analysisEngine + Live Guard prompts). */
  readonly summary?: {
    readonly total_patterns?: number;
    readonly prevalence_score?: number;
    readonly primary_categories?: readonly string[];
  };
}

/**
 * A validated detection, ready to become a `DarkPatternDetection`.
 *
 * This is what `validateAutoLabel` produces: bbox heuristics applied,
 * confidence filtered (>= 0.5), category normalized.
 */
export interface ValidatedDetection {
  readonly category: DarkPatternCategory;
  readonly bbox: BoundingBox;
  readonly confidence: DetectionConfidence;
  readonly severity: DetectionSeverity;
  readonly evidence: string;
  readonly location: string;
  readonly description: string;
  readonly counterMeasure?: string;
  readonly hasBbox: boolean;
}

/**
 * Token usage + latency metadata returned by every inference call.
 *
 * Behaviorally equivalent to the legacy `AIUsageInfo` type.
 */
export interface InferenceUsageInfo {
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly totalTokens: number;
  /** Wall-clock latency in milliseconds. */
  readonly latencyMs: number;
  /** Model name actually used (may differ from config if a provider overrides). */
  readonly modelName: string;
  /** Provider that handled the call (e.g. 'openai', 'anthropic'). */
  readonly provider: string;
}

/**
 * Output of `DetectionInferenceService.detect()`.
 *
 * Contains the validated detections (already NMS-filtered and capped — that
 * post-processing happens in `@darkpatternhunter/detection`, NOT here; this
 * layer returns raw validated detections in confidence order), plus token
 * usage and latency metadata.
 */
export interface DetectionResponse {
  /** Validated detections (confidence >= 0.5), in the order the VLM returned them. */
  readonly detections: readonly ValidatedDetection[];
  /** The raw VLM response (for debugging). */
  readonly raw: RawDetectionResponse;
  /** Token usage + latency. */
  readonly usage: InferenceUsageInfo;
  /** The viewport index this response corresponds to. */
  readonly viewportIndex: number;
}

/**
 * Output of `DetectionInferenceService.verify()`.
 */
export interface VerificationResponse {
  /** Whether the VLM confirmed the pattern is present at the claimed location. */
  readonly confirmed: boolean;
  /** Reason for the verdict. */
  readonly reason: string;
  /** Adjusted confidence (0.0–1.0) — may be higher or lower than the original. */
  readonly adjustedConfidence: DetectionConfidence;
  /** Token usage + latency. */
  readonly usage: InferenceUsageInfo;
}
