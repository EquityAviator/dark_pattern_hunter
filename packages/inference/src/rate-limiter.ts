/**
 * @darkpatternhunter/inference — Provider-aware rate limiter.
 *
 * Behaviorally equivalent: legacy `apps/chrome-extension/src/utils/rateLimiter.ts`.
 *
 * Implements:
 *   - Per-provider inter-request delays
 *   - Exponential backoff on 429 / "rate limit" / "too many requests"
 *   - Request queue (one request at a time per limiter instance)
 *
 * Improvements vs legacy:
 *   - No global mutable state (each `RateLimiter` instance is independent).
 *   - The provider delay is read from the model config's extraConfig.rateLimitDelayMs
 *     (set by `aiConfigToModelConfig()`), not from chrome.storage. This makes the
 *     limiter testable and decouples it from chrome.storage.
 *   - Free-tier OpenRouter detection moved into the rate-limiter (the legacy code
 *     had it in aiConfig — now both can read it from the model config).
 */

import type { DPHModelConfig, AIProvider } from '@darkpatternhunter/configuration';
import { PROVIDER_DEFAULTS } from '@darkpatternhunter/configuration';

/**
 * Rate limiter configuration.
 *
 * Behaviorally equivalent: legacy `RateLimiterConfig`.
 */
export interface RateLimiterConfig {
  /** Delay between requests in ms. */
  readonly delayMs: number;
  /** Max retries on 429 errors. */
  readonly maxRetries: number;
  /** Base delay for retry backoff. */
  readonly retryBaseMs: number;
}

/**
 * Rate limiter state (for UI display).
 *
 * Behaviorally equivalent: legacy `RateLimitState`.
 */
export interface RateLimitState {
  readonly isProcessing: boolean;
  readonly lastRequestTime: number;
  readonly nextRequestTime: number;
  readonly retryCount: number;
  readonly isRetrying: boolean;
  readonly retryDelayRemaining: number;
}

/**
 * The default per-provider rate-limiter configs.
 *
 * Behaviorally equivalent: legacy `PROVIDER_CONFIGS` in rateLimiter.ts.
 *
 * Note: the legacy code used 6000ms for openrouter_free; the configuration
 * package's PROVIDER_DEFAULTS uses 3000ms (a deliberate change documented in
 * ai-config.ts). We use 3000ms here to match the configuration package.
 */
export const PROVIDER_RATE_LIMIT_CONFIGS: Readonly<Record<string, RateLimiterConfig>> = Object.freeze({
  // OpenRouter free models — strict rate limits (10-20 req/min).
  openrouter_free: {
    delayMs: 3000,
    maxRetries: 3,
    retryBaseMs: 6000, // 6s, 12s, 24s backoff
  },
  // OpenRouter paid models — moderate limits.
  openrouter_paid: {
    delayMs: 500,
    maxRetries: 3,
    retryBaseMs: 2000,
  },
  // OpenAI — depends on plan.
  openai: {
    delayMs: 500,
    maxRetries: 3,
    retryBaseMs: 2000,
  },
  // Anthropic.
  anthropic: {
    delayMs: 1000,
    maxRetries: 3,
    retryBaseMs: 2000,
  },
  // Azure.
  azure: {
    delayMs: 500,
    maxRetries: 3,
    retryBaseMs: 2000,
  },
  // Local (LM Studio / UI-TARS / vLLM) — no limits.
  local: {
    delayMs: 300,
    maxRetries: 1,
    retryBaseMs: 1000,
  },
});

/**
 * Pick the rate-limiter config key for a given model config.
 *
 * Behaviorally equivalent: legacy `getProviderDelayMs()` + `getConfigForProvider()`.
 *
 * Free-tier OpenRouter detection: if the model name ends with `:free`, use
 * `openrouter_free`; otherwise use `openrouter_paid`.
 */
export function pickRateLimitKey(modelConfig: DPHModelConfig): string {
  const provider = modelConfig.provider;
  if (provider === 'lmstudio' || provider === 'ui-tars' || provider === 'vllm') {
    return 'local';
  }
  if (provider === 'openrouter') {
    const isFree = modelConfig.modelName.endsWith(':free');
    return isFree ? 'openrouter_free' : 'openrouter_paid';
  }
  // Fall back to the provider name (openai, anthropic, azure, gemini, qwen).
  return provider;
}

/**
 * Resolve the rate-limiter config for a given model config.
 *
 * Combines the per-provider defaults with any explicit override in the model
 * config's `extraConfig.rateLimitDelayMs`.
 */
export function resolveRateLimitConfig(modelConfig: DPHModelConfig): RateLimiterConfig {
  const key = pickRateLimitKey(modelConfig);
  const base = PROVIDER_RATE_LIMIT_CONFIGS[key] ?? PROVIDER_RATE_LIMIT_CONFIGS.openai;

  // Allow extraConfig.rateLimitDelayMs to override the inter-request delay
  // (set by aiConfigToModelConfig() based on provider).
  const extra = (modelConfig.extraConfig ?? {}) as Record<string, unknown>;
  const overrideDelay = extra.rateLimitDelayMs as number | undefined;
  if (typeof overrideDelay === 'number' && overrideDelay > 0) {
    return { ...base, delayMs: overrideDelay };
  }
  return base;
}

/**
 * The initial rate-limit state.
 */
export const INITIAL_RATE_LIMIT_STATE: RateLimitState = Object.freeze({
  isProcessing: false,
  lastRequestTime: 0,
  nextRequestTime: 0,
  retryCount: 0,
  isRetrying: false,
  retryDelayRemaining: 0,
});

/**
 * A provider-aware rate limiter.
 *
 * Behaviorally equivalent: legacy `executeWithRateLimit()` + the module-level
 * state in rateLimiter.ts, but encapsulated in a class for testability.
 *
 * Usage:
 * ```ts
 * const limiter = new RateLimiter(modelConfig);
 * const result = await limiter.execute(() => callAI(), { label: 'detection' });
 * ```
 */
export class RateLimiter {
  private state: RateLimitState = { ...INITIAL_RATE_LIMIT_STATE };
  private readonly config: RateLimiterConfig;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(
    modelConfig: DPHModelConfig,
    options?: {
      /** Override the time source (for tests). Defaults to Date.now. */
      readonly nowImpl?: () => number;
      /** Override the sleep implementation (for tests). Defaults to setTimeout. */
      readonly sleepImpl?: (ms: number) => Promise<void>;
    },
  ) {
    this.config = resolveRateLimitConfig(modelConfig);
    this.now = options?.nowImpl ?? (() => Date.now());
    this.sleep =
      options?.sleepImpl ??
      ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  }

  /**
   * Wait for the inter-request delay if needed.
   *
   * Behaviorally equivalent: legacy `waitForRateLimit()`.
   */
  async waitForRateLimit(): Promise<void> {
    const now = this.now();
    const elapsed = now - this.state.lastRequestTime;
    if (elapsed < this.config.delayMs) {
      const waitTime = this.config.delayMs - elapsed;
      await this.sleep(waitTime);
    }
    this.state = {
      ...this.state,
      lastRequestTime: this.now(),
      nextRequestTime: this.now() + this.config.delayMs,
    };
  }

  /**
   * Check if currently rate limited.
   *
   * Behaviorally equivalent: legacy `isRateLimited()`.
   */
  isRateLimited(): boolean {
    return this.state.isProcessing || this.now() < this.state.nextRequestTime;
  }

  /**
   * Get time until next request allowed (in seconds, 0 if ready).
   *
   * Behaviorally equivalent: legacy `getTimeUntilNextRequest()`.
   */
  getTimeUntilNextRequest(): number {
    const remaining = this.state.nextRequestTime - this.now();
    return Math.max(0, Math.ceil(remaining / 1000));
  }

  /**
   * Get current state (for UI display).
   *
   * Behaviorally equivalent: legacy `getRateLimitState()`.
   */
  getState(): RateLimitState {
    return { ...this.state };
  }

  /**
   * Execute a function with automatic rate limiting and retry on 429.
   *
   * Behaviorally equivalent: legacy `executeWithRateLimit()`.
   */
  async execute<T>(
    fn: () => Promise<T>,
    options?: {
      readonly maxRetries?: number;
      readonly retryBaseMs?: number;
      readonly label?: string;
    },
  ): Promise<T> {
    const label = options?.label ?? 'AI request';
    const maxRetries = options?.maxRetries ?? this.config.maxRetries;
    const retryBaseMs = options?.retryBaseMs ?? this.config.retryBaseMs;

    await this.waitForRateLimit();
    this.state = { ...this.state, isProcessing: true };

    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
      try {
        if (attempt > 1) {
          // Exponential backoff: retryBaseMs, 2x, 4x, ...
          const backoffDelay = retryBaseMs * Math.pow(2, attempt - 2);
          this.state = {
            ...this.state,
            retryDelayRemaining: Math.ceil(backoffDelay / 1000),
            isRetrying: true,
          };
          await this.sleep(backoffDelay);
          this.state = {
            ...this.state,
            lastRequestTime: this.now(),
            isRetrying: false,
            retryDelayRemaining: 0,
          };
        }

        const result = await fn();
        this.state = {
          ...this.state,
          retryCount: 0,
          isProcessing: false,
        };
        return result;
      } catch (error) {
        lastError = error as Error;
        const errorMessage = lastError.message.toLowerCase();
        const isRateLimitError =
          errorMessage.includes('429') ||
          errorMessage.includes('rate limit') ||
          errorMessage.includes('too many requests');

        if (!isRateLimitError) {
          this.state = { ...this.state, isProcessing: false };
          throw lastError;
        }

        this.state = { ...this.state, retryCount: attempt };
        if (attempt > maxRetries) {
          this.state = {
            ...this.state,
            isProcessing: false,
            isRetrying: false,
          };
          throw new Error(
            `[${label}] Rate limit exceeded after ${maxRetries} retries. Please wait a moment and try again.`,
          );
        }
      }
    }

    this.state = { ...this.state, isProcessing: false };
    throw lastError;
  }

  /**
   * Reset the rate limiter state (for tests).
   *
   * Behaviorally equivalent: legacy `resetRateLimiter()`.
   */
  reset(): void {
    this.state = { ...INITIAL_RATE_LIMIT_STATE };
  }
}

/**
 * Convenience: execute a function with rate limiting, using a fresh limiter.
 *
 * Behaviorally equivalent: legacy `executeWithRateLimit()` (module-level).
 *
 * Note: this creates a new limiter on each call, so inter-call delay tracking
 * is lost. For real rate limiting across multiple calls, hold a `RateLimiter`
 * instance across calls.
 */
export async function executeWithRateLimit<T>(
  fn: () => Promise<T>,
  modelConfig: DPHModelConfig,
  options?: {
    readonly maxRetries?: number;
    readonly retryBaseMs?: number;
    readonly label?: string;
  },
): Promise<T> {
  const limiter = new RateLimiter(modelConfig);
  return limiter.execute(fn, options);
}

/**
 * Get the inter-request delay for a provider (no instance needed).
 *
 * Behaviorally equivalent: legacy `getProviderDelayMs()` (async version).
 */
export function getProviderDelayMs(provider: AIProvider, modelName?: string): number {
  const fakeConfig: DPHModelConfig = {
    provider,
    modelName: modelName ?? 'unknown',
    baseUrl: PROVIDER_DEFAULTS[provider].baseUrl,
    apiKey: 'unused',
    maxTokens: 2048,
    temperature: 0.1,
    supportsImages: false,
  };
  return resolveRateLimitConfig(fakeConfig).delayMs;
}
