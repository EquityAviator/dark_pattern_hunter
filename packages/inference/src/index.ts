/**
 * @darkpatternhunter/inference — Public entry point.
 *
 * Exports the DetectionInferenceService interface and factory, the request/response
 * types, the provider abstraction, prompt builders, response parser, bbox normalizer,
 * context sanitizer, and rate limiter.
 */

// Core service.
export {
  createInferenceService,
  createInferenceServiceAsync,
} from './inference-service.js';
export type {
  DetectionInferenceService,
  CreateInferenceServiceOptions,
} from './inference-service.js';

// Request / response types.
export type {
  BboxSpace,
  DetectionLanguage,
  DetectionMark,
  DetectionPromptVariant,
  DetectionRequest,
  JourneyPromptContext,
  VerificationRequest,
} from './inference-request.js';
export type {
  RawDetection,
  RawDetectionResponse,
  ValidatedDetection,
  InferenceUsageInfo,
  DetectionResponse,
  VerificationResponse,
} from './inference-response.js';

// Provider abstraction.
export * from './providers/index.js';

// Prompts.
export * from './prompts/index.js';

// Parsing.
export * from './parsing/index.js';

// Security.
export * from './security/index.js';

// Rate limiter.
export {
  RateLimiter,
  executeWithRateLimit,
  resolveRateLimitConfig,
  pickRateLimitKey,
  getProviderDelayMs,
  PROVIDER_RATE_LIMIT_CONFIGS,
  INITIAL_RATE_LIMIT_STATE,
} from './rate-limiter.js';
export type {
  RateLimiterConfig,
  RateLimitState,
} from './rate-limiter.js';

// Reasoning-preserving detection cascade (category batches before thinking off).
export * from './thinking-cascade.js';

// Model discovery (model lists, capabilities, local server detection).
export * from './discovery/index.js';
