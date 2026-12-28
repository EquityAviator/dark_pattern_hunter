/**
 * @darkpatternhunter/inference — DetectionInferenceService interface + factory.
 *
 * This is the DPH-native replacement for the inherited Midscene `callAI()`
 * dispatcher. Consumers interact with this interface only — providers are an
 * internal implementation detail.
 *
 * Behaviorally equivalent: legacy `callAIWithObjectResponse()` for the
 * detection use case, but:
 *   - Uses `DetectionRequest` / `DetectionResponse` types instead of generic
 *     `ChatCompletionMessageParam[]`.
 *   - Picks the right provider internally based on `modelConfig.provider`.
 *   - Applies rate limiting, JSON parsing, bbox normalization, and validation
 *     in one pipeline.
 */

import { type DPHModelConfig, isLocalModel } from '@darkpatternhunter/configuration';
import { asDetectionConfidence } from '@darkpatternhunter/domain';

import type { DetectionRequest, VerificationRequest } from './inference-request.js';
import type {
  DetectionResponse,
  InferenceUsageInfo,
  RawDetection,
  RawDetectionResponse,
  VerificationResponse,
} from './inference-response.js';
import type { InferenceProvider, ProviderChatRequest, ProviderChatResponse, ProviderMessage } from './providers/provider.js';
import { createProvider, createProviderAsync } from './providers/index.js';
import { safeParseJson, ThinkingTruncatedError } from './parsing/response-parser.js';
import { buildMarksMessages, marksToRawDetections } from './prompts/marks-prompt.js';
import { validateAutoLabels } from './parsing/response-validator.js';
import {
  DetectionPromptBuilder,
  buildVerificationSystemPrompt,
  buildVerificationUserPrompt,
} from './prompts/index.js';
import { buildPromptContext } from './security/prompt-context.js';
import { sanitizeAndRedact } from './security/context-sanitizer.js';
import { RateLimiter } from './rate-limiter.js';

/**
 * The detection inference service interface.
 *
 * Consumers call `detect()` for the primary VLM detection pass and `verify()`
 * for the optional second-pass verification.
 */
export interface DetectionInferenceService {
  detect(request: DetectionRequest): Promise<DetectionResponse>;
  verify(request: VerificationRequest): Promise<VerificationResponse>;
}

/**
 * Options for the factory.
 */
export interface CreateInferenceServiceOptions {
  /** Pre-built provider (for tests / custom providers). */
  readonly provider?: InferenceProvider;
  /** Pre-built rate limiter (for tests). */
  readonly rateLimiter?: RateLimiter;
  /** Whether to sanitize DOM + redact PII before sending to the VLM. Default: true. */
  readonly sanitizeDom?: boolean;
}

/**
 * Create a DetectionInferenceService for the given model config.
 *
 * Behaviorally equivalent: legacy `callAIWithObjectResponse()` (for the
 * detection use case), but with explicit request/response types and provider
 * abstraction.
 */
export function createInferenceService(
  modelConfig: DPHModelConfig,
  options?: CreateInferenceServiceOptions,
): DetectionInferenceService {
  // The provider may need async init (Azure with @azure/identity).
  // For sync factory callers using Azure, they must use createInferenceServiceAsync().
  let provider: InferenceProvider | undefined = options?.provider;
  if (!provider) {
    if (modelConfig.protocol === 'azure' || modelConfig.provider === 'azure') {
      throw new Error(
        'Azure provider requires async initialization. Use createInferenceServiceAsync() or pass options.provider.',
      );
    }
    provider = createProvider(modelConfig);
  }
  const rateLimiter = options?.rateLimiter ?? new RateLimiter(modelConfig);
  const sanitizeDom = options?.sanitizeDom ?? true;

  return new DefaultDetectionInferenceService(
    modelConfig,
    provider,
    rateLimiter,
    sanitizeDom,
  );
}

/**
 * Async factory — required for Azure (which may import @azure/identity).
 */
export async function createInferenceServiceAsync(
  modelConfig: DPHModelConfig,
  options?: CreateInferenceServiceOptions,
): Promise<DetectionInferenceService> {
  const provider = options?.provider ?? (await createProviderAsync(modelConfig));
  return createInferenceService(modelConfig, { ...options, provider });
}

/**
 * The default implementation of DetectionInferenceService.
 */
class DefaultDetectionInferenceService implements DetectionInferenceService {
  constructor(
    private readonly modelConfig: DPHModelConfig,
    private readonly provider: InferenceProvider,
    private readonly rateLimiter: RateLimiter,
    private readonly sanitizeDom: boolean,
  ) {}

  /**
   * Call the provider and parse its JSON answer, with one automatic
   * escalation retry for reasoning models: if the model spent the whole
   * response on thinking (`ThinkingTruncatedError`), re-ask with thinking
   * switched off (`noThink`). Cloud models also get a doubled max-token
   * budget (capped at 16384); local servers do not, because their context
   * window (often 6K–8K) is the real limit and more tokens only means more
   * thinking.
   */
  private async chatWithThinkingEscalation(
    messages: readonly ProviderMessage[],
    modelConfig: DPHModelConfig,
    label: string,
    thinkingFallback: 'no-think' | 'none' = 'no-think',
    startWithoutThinking = false,
  ): Promise<{ providerResponse: ProviderChatResponse; parsed: unknown }> {
    let cfg = modelConfig;
    let noThink = startWithoutThinking;
    for (let attempt = 0; ; attempt++) {
      const chatRequest: ProviderChatRequest = {
        messages,
        modelConfig: cfg,
        responseFormat: 'json',
        noThink,
      };
      // eslint-disable-next-line no-await-in-loop -- escalation is intentionally sequential
      try {
        const providerResponse = await this.rateLimiter.execute(
          () => this.provider.chat(chatRequest),
          { label },
        );
        const parsed = safeParseJson(providerResponse.content, cfg.vlMode);
        return { providerResponse, parsed };
      } catch (err) {
        if (err instanceof ThinkingTruncatedError && attempt === 0 && !noThink && thinkingFallback === 'no-think') {
          noThink = true;
          if (!isLocalModel(cfg)) {
            cfg = {
              ...cfg,
              maxTokens: Math.min((cfg.maxTokens || 4096) * 2, 16384),
            };
          }
          continue;
        }
        throw err;
      }
    }
  }

  async detect(request: DetectionRequest): Promise<DetectionResponse> {
    // 0. Normalize the screenshot to a data URL (providers embed it as
    //    image_url.url; observation returns raw base64).
    const screenshot = request.screenshot.startsWith('data:')
      ? request.screenshot
      : `data:image/png;base64,${request.screenshot}`;

    // 1. Sanitize DOM (strip scripts/event handlers, redact PII).
    const sanitizedDom = request.dom
      ? this.sanitizeDom
        ? sanitizeAndRedact(request.dom)
        : request.dom
      : undefined;

    // 2. Build the prompt context + messages.
    const variant = request.promptVariant ?? 'viewport';
    const ctx = buildPromptContext({
      trusted: {
        taxonomy: request.taxonomy,
        language: request.language,
        viewportIndex: request.viewportIndex,
        viewportLabel: request.viewportLabel,
        url: request.url,
        pageTitle: request.pageTitle,
        journey: request.journeyContext
          ? {
              flow: request.journeyContext.flow,
              stage: request.journeyContext.stage,
              stepNumber: request.journeyContext.stepNumber,
              stepCount: request.journeyContext.stepCount,
            }
          : undefined,
      },
      untrusted: {
        journeyFacts: request.journeyContext?.facts,
        screenshot,
        sanitizedDom,
        domHtml: request.dom,
        temporalEvidence: request.temporalEvidence,
        ragContext: request.ragContext,
        supportingEvidence: request.supportingEvidence,
      },
    });

    // The marks variant is built from the numbered DOM candidates directly.
    const marks = variant === 'marks' ? (request.marks ?? []) : undefined;
    const messages = marks
      ? buildMarksMessages({
          screenshot,
          marks,
          taxonomy: request.taxonomy,
          url: request.url,
          witnessFacts: request.witnessFacts,
          pageText: request.markClaims ? undefined : sanitizedDom,
          claims: request.markClaims,
        })
      : new DetectionPromptBuilder(variant).build(ctx);

    // 3. Call the provider (with automatic thinking-budget escalation retry)
    //    and parse the response.
    const { providerResponse, parsed } = await this.chatWithThinkingEscalation(
      messages,
      request.modelConfig,
      `detection-${variant}`,
      request.thinkingFallback,
      request.thinking === 'off',
    );

    // 5. Normalize into a RawDetectionResponse.
    const raw = normalizeRawResponse(parsed);

    // 6. Validate each detection (bbox heuristics, confidence filter).
    const rawPatterns = marks ? marksToRawDetections(parsed, marks) : extractPatterns(raw);
    const validated = validateAutoLabels(
      rawPatterns,
      providerResponse.modelName,
      request.imageWidth,
      request.imageHeight,
      marks ? 'pixelXYWH' : (request.bboxSpace ?? 'auto'),
    );

    // 7. Build the usage info.
    const usage: InferenceUsageInfo = {
      promptTokens: providerResponse.usage?.promptTokens ?? 0,
      completionTokens: providerResponse.usage?.completionTokens ?? 0,
      totalTokens: providerResponse.usage?.totalTokens ?? 0,
      latencyMs: providerResponse.latencyMs,
      modelName: providerResponse.modelName,
      provider: this.provider.name,
    };

    return {
      detections: validated,
      raw,
      usage,
      viewportIndex: request.viewportIndex,
    };
  }

  async verify(request: VerificationRequest): Promise<VerificationResponse> {
    // 1. Build the verification messages directly (bypass the variant dispatcher
    //    since verification uses the claimed category/bbox/evidence).
    const sanitizedDom = request.dom
      ? this.sanitizeDom
        ? sanitizeAndRedact(request.dom)
        : request.dom
      : undefined;

    const system = buildVerificationSystemPrompt();
    const userText = buildVerificationUserPrompt(
      request.category,
      request.bbox,
      request.evidence,
      request.imageWidth,
      request.imageHeight,
      sanitizedDom,
    );

    const messages = [
      { role: 'system' as const, content: system },
      {
        role: 'user' as const,
        content: [
          { type: 'text' as const, text: userText },
          {
            type: 'image_url' as const,
            image_url: {
              url: request.screenshot.startsWith('data:')
                ? request.screenshot
                : `data:image/png;base64,${request.screenshot}`,
            },
          },
        ],
      },
    ];

    const { providerResponse, parsed } = await this.chatWithThinkingEscalation(
      messages,
      request.modelConfig,
      'verification',
    );
    const result = parsed as {
      confirmed?: boolean;
      reason?: string;
      adjustedConfidence?: number;
    };

    const confirmed = !!result.confirmed;
    const reason = result.reason ?? '(no reason provided)';
    const adjustedConfidence = asDetectionConfidence(
      typeof result.adjustedConfidence === 'number'
        ? Math.max(0, Math.min(1, result.adjustedConfidence))
        : 0.5,
    );

    const usage: InferenceUsageInfo = {
      promptTokens: providerResponse.usage?.promptTokens ?? 0,
      completionTokens: providerResponse.usage?.completionTokens ?? 0,
      totalTokens: providerResponse.usage?.totalTokens ?? 0,
      latencyMs: providerResponse.latencyMs,
      modelName: providerResponse.modelName,
      provider: this.provider.name,
    };

    return {
      confirmed,
      reason,
      adjustedConfidence,
      usage,
    };
  }
}

/**
 * Normalize a parsed JSON value into a RawDetectionResponse.
 *
 * Behaviorally equivalent: legacy `autoLabelScreenshot()` pattern extraction
 * (handles both `{patterns: [...]}` and strict single-object schemas).
 */
function normalizeRawResponse(parsed: unknown): RawDetectionResponse {
  if (!parsed || typeof parsed !== 'object') {
    return { patterns: [] };
  }
  const obj = parsed as Record<string, unknown>;
  // If it has a `patterns` array, use it.
  if (Array.isArray(obj.patterns)) {
    return obj as unknown as RawDetectionResponse;
  }
  // If it has a `type` field (strict single-object schema), wrap as a single pattern.
  if (typeof obj.type === 'string') {
    const single: RawDetection = {
      category: obj.type as string,
      type: obj.type as string,
      bbox: (obj.bbox as readonly [number, number, number, number] | null) ?? null,
      confidence: typeof obj.confidence === 'number' ? obj.confidence : undefined,
      modelConfidence: typeof obj.modelConfidence === 'number' ? obj.modelConfidence : undefined,
      description: typeof obj.description === 'string' ? obj.description : undefined,
      severity: obj.severity as RawDetection['severity'],
      evidence: typeof obj.evidence === 'string' ? obj.evidence : undefined,
      location: typeof obj.location === 'string' ? obj.location : undefined,
      element_hint: obj.element_hint as RawDetection['element_hint'],
    };
    return { patterns: [single], summary: obj.summary as RawDetectionResponse['summary'] };
  }
  // No patterns and no type — return empty.
  return { patterns: [], summary: obj.summary as RawDetectionResponse['summary'] };
}

/**
 * Extract the patterns array from a RawDetectionResponse, accounting for the
 * strict single-object fallback.
 *
 * Behaviorally equivalent: legacy `parsedPatterns.push(...)` logic.
 */
function extractPatterns(raw: RawDetectionResponse): readonly RawDetection[] {
  if (raw.patterns && Array.isArray(raw.patterns)) {
    return raw.patterns;
  }
  if (typeof raw.type === 'string') {
    // Strict single-object: synthesize a single pattern from the top-level fields.
    const c = typeof raw.confidence === 'number'
      ? raw.confidence
      : typeof raw.modelConfidence === 'number'
        ? raw.modelConfidence
        : 0;
    return [{
      category: raw.type,
      type: raw.type,
      bbox: raw.bbox ?? null,
      confidence: c,
      description: raw.description ?? undefined,
      severity: raw.severity,
      evidence: raw.evidence ?? undefined,
      location: raw.location ?? undefined,
      element_hint: raw.element_hint,
    }];
  }
  return [];
}
